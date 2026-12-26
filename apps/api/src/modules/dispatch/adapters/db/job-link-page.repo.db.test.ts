// B654, B655: presses that arrive at once, each on its own connection. The job row is held so their
// order is known; every case runs both ways round.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md and b655.md, "Lock order and races")
import { randomUUID } from "node:crypto";
import type { MadeJobLink } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";

let db: TestDb;
// The page's own pool: 6 presses at once are 6 connections.
let page: ReturnType<TestDb["app"]>;
let office: ReturnType<TestDb["app"]>;
const email = createFakeEmailSender();

beforeAll(async () => {
  db = await startTestDb();
  page = db.app({ db: db.openDb(8) });
  office = db.app({ db: db.openDb(4), email });
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512554${String(1000 + phoneCount++).padStart(4, "0")}`;

const call = (bearer: string, method: string, path: string, body?: unknown) =>
  office.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(method === "POST" ? { "idempotency-key": randomUUID() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}

/** An owner, one tech with the app, and a new job. */
async function setup() {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  await ok(
    call((await db.tokenFor(ownerId)).bearer, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  // An email to a customer needs the postal address.
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const owner = (await db.tokenFor(ownerId)).bearer;
  const phone = nextPhone();
  const techId = await db.signUp(phone);
  const { token } = await ok<{ token: string }>(
    call(owner, "POST", "/v1/invites", { businessId, phone, name: "Ann" }),
    201,
  );
  await ok(call((await db.tokenFor(techId)).bearer, "POST", "/v1/invites/join", { token }));
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const customerEmail = `carla-${jobId}@example.com`;
  await ok(
    call(owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId,
      phone: nextPhone(),
      customerName: "Carla",
      customerEmail,
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    }),
    201,
  );
  return {
    businessId,
    jobId,
    customerEmail,
    owner,
    tech: { id: techId, bearer: (await db.tokenFor(techId)).bearer },
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

async function send(s: Setup, name = "Rosa") {
  const phone = nextPhone();
  const made = await ok<MadeJobLink>(
    call(s.owner, "POST", `/v1/jobs/${s.jobId}/links`, {
      businessId: s.businessId,
      name,
      phone,
      techPercent: 45,
    }),
    201,
  );
  return {
    id: made.link.id,
    techId: made.link.techId,
    token: made.url.slice(made.url.lastIndexOf("/") + 1),
    digits: phone.slice(-4),
  };
}
type Link = Awaited<ReturnType<typeof send>>;

/** Opens the link in a new browser; answers its cookie header. */
async function opened(link: Link) {
  const response = await page.request(`/j/${link.token}`);
  const [pair = ""] = (response.headers.getSetCookie()[0] ?? "").split(";");
  expect(pair, `cookie of a ${response.status}`).toMatch(/^__Secure-jl_[0-9a-f]{16}=/);
  return pair;
}
const press = (link: Link, button: string, cookie: string, body = "") =>
  page.request(`/j/${link.token}/${button}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body,
  });
const accept = (link: Link, cookie: string, digits = link.digits) =>
  press(link, "accept", cookie, `digits=${digits}`);
const move = (link: Link, cookie: string, status: string) =>
  press(link, "status", cookie, `status=${status}`);
const giveBack = (link: Link, cookie: string) => press(link, "give-back", cookie, "reason=late");

/** A job on a link that its browser has. */
async function taken() {
  const s = await setup();
  const link = await send(s);
  const cookie = await opened(link);
  expect((await accept(link, cookie)).status).toBe(303);
  return { s, link, cookie };
}

const inOffice = (s: Setup, path: string, more: object = {}) =>
  call(s.owner, "POST", `/v1/jobs/${s.jobId}/${path}`, { businessId: s.businessId, ...more });

/** The gate for a removal: refused, it never waits at the job. Every press holds the person first. */
const inOrderAtPerson = (link: Link, calls: Parameters<typeof inOrderAtRow>[2]) =>
  inOrderAtRow(
    db.admin,
    (tx) => tx`select 1 from identity.outside_techs where user_id = ${link.techId} for update`,
    calls,
  );
const removePerson = (s: Setup, link: Link) =>
  call(s.owner, "DELETE", `/v1/outside-techs/${link.techId}?businessId=${s.businessId}`);

const jobOf = async (jobId: string) =>
  (await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`)[0];
const linkOf = async (link: Link) =>
  (
    await db.admin`
      select end_reason, wrong_tries::int as tries from dispatch.job_links where id = ${link.id}`
  )[0];
const statuses = (answers: Response[]) => answers.map((answer) => answer.status);

const movesOf = async (jobId: string) =>
  (
    await db.admin<{ to_status: string }[]>`
      select to_status from jobs.job_events
       where job_id = ${jobId} and to_status in ('on_the_way', 'arrived') order by occurred_at, id`
  ).map((row) => row.to_status);

/** Per rival of a press on a taken job: both answers in order, and what is left, for each order. */
interface TakenLeft {
  answers: number[];
  end: string | null;
  job: "new" | "accepted" | "on_the_way" | "done" | "canceled";
}
const takenRivals: {
  name: string;
  rival: (s: Setup, link: Link) => Response | Promise<Response>;
  meetAt?: "person";
  status: { first: TakenLeft; second: TakenLeft };
  giveBack: { first: TakenLeft; second: TakenLeft };
}[] = [
  {
    name: "take back",
    rival: (s) => inOffice(s, "take-back"),
    status: {
      first: { answers: [200, 410], end: "taken_back", job: "new" },
      second: { answers: [303, 200], end: "taken_back", job: "new" },
    },
    giveBack: {
      first: { answers: [200, 410], end: "taken_back", job: "new" },
      // Second, the job has no tech already: 200, and nothing changes.
      second: { answers: [200, 200], end: "given_back", job: "new" },
    },
  },
  {
    name: "cancel",
    rival: (s) => inOffice(s, "cancel", { reason: "Customer changed their mind" }),
    status: {
      first: { answers: [200, 410], end: "canceled", job: "canceled" },
      second: { answers: [303, 200], end: "canceled", job: "canceled" },
    },
    giveBack: {
      first: { answers: [200, 410], end: "canceled", job: "canceled" },
      second: { answers: [200, 200], end: "given_back", job: "canceled" },
    },
  },
  {
    name: "New link",
    rival: (s, link) => inOffice(s, `links/${link.id}/renew`),
    status: {
      first: { answers: [201, 410], end: "replaced", job: "accepted" },
      second: { answers: [303, 201], end: "replaced", job: "on_the_way" },
    },
    giveBack: {
      first: { answers: [201, 410], end: "replaced", job: "accepted" },
      second: { answers: [200, 409], end: "given_back", job: "new" },
    },
  },
  {
    name: "the owner's own status",
    rival: (s) => inOffice(s, "status", { status: "on_the_way" }),
    status: {
      first: { answers: [200, 303], end: null, job: "on_the_way" },
      second: { answers: [303, 200], end: null, job: "on_the_way" },
    },
    giveBack: {
      first: { answers: [200, 200], end: "given_back", job: "new" },
      second: { answers: [200, 409], end: "given_back", job: "new" },
    },
  },
  {
    name: "Close by the owner",
    rival: (s) =>
      inOffice(s, "close", {
        result: "done",
        amountCents: 15_000,
        parts: [],
        paymentMethod: "cash",
      }),
    // Close first: the closed page, 200.
    status: {
      first: { answers: [200, 200], end: null, job: "done" },
      second: { answers: [303, 200], end: null, job: "done" },
    },
    giveBack: {
      first: { answers: [200, 200], end: null, job: "done" },
      second: { answers: [200, 409], end: "given_back", job: "new" },
    },
  },
  {
    name: "removing the person",
    rival: removePerson,
    meetAt: "person",
    // They hold an open job: only a give back lets them go.
    status: {
      first: { answers: [409, 303], end: null, job: "on_the_way" },
      second: { answers: [303, 409], end: null, job: "on_the_way" },
    },
    giveBack: {
      first: { answers: [409, 200], end: "given_back", job: "new" },
      second: { answers: [200, 204], end: "given_back", job: "new" },
    },
  },
];

interface Left {
  answers: number[];
  end: string | null;
  job: "new" | "offered" | "accepted";
}
/** Per rival of Accept: both answers in order, and what is left, when it is first and when it is second. */
const rivals: {
  name: string;
  rival: (s: Setup, link: Link, cookie: string) => Response | Promise<Response>;
  first: Left;
  second: Left;
}[] = [
  {
    name: "Not this time",
    rival: (_s, link, cookie) => press(link, "decline", cookie),
    first: { answers: [200, 410], end: "said_no", job: "new" },
    second: { answers: [303, 200], end: null, job: "accepted" },
  },
  {
    name: "stop",
    rival: (s, link) => inOffice(s, `links/${link.id}/stop`),
    first: { answers: [200, 410], end: "stopped", job: "new" },
    second: { answers: [303, 409], end: null, job: "accepted" },
  },
  {
    name: "New link",
    rival: (s, link) => inOffice(s, `links/${link.id}/renew`),
    first: { answers: [201, 410], end: "replaced", job: "offered" },
    second: { answers: [303, 201], end: "replaced", job: "accepted" },
  },
  {
    name: "take back",
    rival: (s) => inOffice(s, "take-back"),
    // First, there is nothing to take back yet.
    first: { answers: [409, 303], end: null, job: "accepted" },
    second: { answers: [303, 200], end: "taken_back", job: "new" },
  },
];

describe("presses at once", () => {
  it('Given two people press Accept at once, by link or in the app, when both arrive, then one gets the job and the other sees "Someone else took this job"', async () => {
    // Two links.
    const s = await setup();
    const [rosa, sam] = [await send(s, "Rosa"), await send(s, "Sam")];
    const [first, second] = [await opened(rosa), await opened(sam)];

    const byLink = await inOrderAtJobRow(db.admin, s.jobId, [
      () => accept(rosa, first),
      () => accept(sam, second),
    ]);

    await expectNoCrash(byLink);
    expect(statuses(byLink)).toEqual([303, 409]);
    expect(await byLink[1]?.text()).toContain("Someone else took this job");
    expect(await jobOf(s.jobId)).toEqual({ status: "accepted", tech_id: rosa.techId });

    // A link and the app, both ways round.
    for (const linkFirst of [true, false]) {
      const one = await setup();
      const link = await send(one);
      await ok(inOffice(one, "offers", { techIds: [one.tech.id] }), 201);
      const cookie = await opened(link);
      const toAccept = () => accept(link, cookie);
      const inApp = () =>
        call(one.tech.bearer, "POST", `/v1/jobs/${one.jobId}/accept`, {
          businessId: one.businessId,
        });

      const answers = await inOrderAtJobRow(
        db.admin,
        one.jobId,
        linkFirst ? [toAccept, inApp] : [inApp, toAccept],
      );

      await expectNoCrash(answers);
      expect(statuses(answers)).toEqual(linkFirst ? [303, 409] : [200, 409]);
      if (!linkFirst) expect(await answers[1]?.text()).toContain("Someone else took this job");
      expect(await jobOf(one.jobId)).toEqual({
        status: "accepted",
        tech_id: linkFirst ? link.techId : one.tech.id,
      });
    }
  });

  it("Given two browsers with the right digits press Accept on one link at once, when both arrive, then one has the job and the other sees that it is open somewhere else", async () => {
    const s = await setup();
    const link = await send(s);
    const [first, second] = [await opened(link), await opened(link)];

    const answers = await inOrderAtJobRow(db.admin, s.jobId, [
      () => accept(link, first),
      () => accept(link, second),
    ]);

    await expectNoCrash(answers);
    expect(statuses(answers)).toEqual([303, 403]);
    expect(await answers[1]?.text()).toContain("This job is open somewhere else");
    const after = [first, second].map((cookie) =>
      page.request(`/j/${link.token}`, { headers: { cookie } }),
    );
    expect(statuses(await Promise.all(after))).toEqual([200, 403]);
  });

  it("Given 6 wrong tries at once, when all arrive, then 5 are counted and the link stopped", async () => {
    const s = await setup();
    const link = await send(s);
    const cookie = await opened(link);

    const answers = await inOrderAtJobRow(
      db.admin,
      s.jobId,
      Array.from({ length: 6 }, () => () => accept(link, cookie, "0000")),
    );

    await expectNoCrash(answers);
    expect(statuses(answers)).toEqual([422, 422, 422, 422, 410, 410]);
    expect(await linkOf(link)).toEqual({ end_reason: "wrong_digits", tries: 5 });
    expect(await jobOf(s.jobId)).toEqual({ status: "new", tech_id: null });
  });

  it.each(
    rivals.flatMap((rival) => [
      { ...rival, order: "first", want: rival.first },
      { ...rival, order: "second", want: rival.second },
    ]),
  )(
    "Given Accept beside Not this time, stop, New link, take back or the timer, when both arrive, then the first one at the job decides and there is no deadlock ($name $order)",
    async ({ rival, order, want }) => {
      const s = await setup();
      const link = await send(s);
      const cookie = await opened(link);
      const both = [() => rival(s, link, cookie), () => accept(link, cookie)];

      const answers = await inOrderAtJobRow(
        db.admin,
        s.jobId,
        order === "first" ? both : both.reverse(),
      );

      await expectNoCrash(answers);
      expect(statuses(answers)).toEqual(want.answers);
      expect((await linkOf(link))?.end_reason).toBe(want.end);
      expect(await jobOf(s.jobId)).toEqual({
        status: want.job,
        tech_id: want.job === "accepted" ? link.techId : null,
      });
    },
  );

  // The timer never waits: it leaves a job someone holds for its next minute.
  it("Given Accept beside Not this time, stop, New link, take back or the timer, when both arrive, then the first one at the job decides and there is no deadlock (timer)", async () => {
    const s = await setup();
    const link = await send(s);
    const cookie = await opened(link);
    await db.admin`update dispatch.job_links set ends_at = now() - interval '1 minute' where id = ${link.id}`;
    const timer = () => db.admin`select dispatch.end_old_links(100)`;

    const [late, , again] = await Promise.all([
      accept(link, cookie),
      timer(),
      accept(link, cookie),
    ]);
    await timer();

    expect(statuses([late, again])).toEqual([410, 410]);
    expect(await linkOf(link)).toEqual({ end_reason: "ran_out", tries: 0 });
    expect(await jobOf(s.jobId)).toEqual({ status: "new", tech_id: null });
  });

  // Accept is pressed on a live link and waits at the job. Its end passes, the timer comes: still theirs.
  it("Given Accept beside Not this time, stop, New link, take back or the timer, when both arrive, then the first one at the job decides and there is no deadlock (Accept first, then the timer)", async () => {
    const s = await setup();
    const link = await send(s);
    const cookie = await opened(link);
    const timer = () => db.admin`select dispatch.end_old_links(100)`;

    const pressed = await db.admin.begin(async (tx) => {
      const [me] = await tx`
        select pg_backend_pid() as pid from jobs.jobs where id = ${s.jobId} for update`;
      const both = [accept(link, cookie), accept(link, cookie)];
      await untilWaiting(db.admin, me?.pid as number, both.length);
      await db.admin`update dispatch.job_links set ends_at = now() where id = ${link.id}`;
      await timer();
      return { both };
    });
    const answers = await Promise.all(pressed.both);
    await timer();

    await expectNoCrash(answers);
    expect(statuses(answers)).toEqual([303, 303]);
    expect(await linkOf(link)).toEqual({ end_reason: null, tries: 0 });
    expect(await jobOf(s.jobId)).toEqual({ status: "accepted", tech_id: link.techId });
  });

  it.each([
    { order: "removal first", want: [204, 410], end: "stopped", taken: false },
    { order: "Accept first", want: [303, 409], end: null, taken: true },
  ])(
    "Given Accept beside the removal of the person, when both arrive, then either the job is theirs and the removal is refused with `has_open_job`, or they are removed and the link has ended ($order)",
    async ({ want, end, taken }) => {
      const s = await setup();
      const link = await send(s);
      const cookie = await opened(link);
      const remove = () => removePerson(s, link);
      const both = [remove, () => accept(link, cookie)];

      const answers = await inOrderAtJobRow(db.admin, s.jobId, taken ? both.reverse() : both);

      await expectNoCrash(answers);
      expect(statuses(answers)).toEqual(want);
      expect((await answers[1]?.text())?.includes("has_open_job")).toBe(taken);
      expect(await jobOf(s.jobId)).toEqual({
        status: taken ? "accepted" : "new",
        tech_id: taken ? link.techId : null,
      });
      expect((await linkOf(link))?.end_reason).toBe(end);
    },
  );
});

describe("presses on a taken job at once (B655)", () => {
  it.each(
    takenRivals.flatMap(({ name, rival, meetAt, ...wants }) =>
      (["status", "giveBack"] as const).flatMap((button) =>
        (["first", "second"] as const).map((order) => ({
          name,
          rival,
          meetAt,
          button,
          order,
          want: wants[button][order],
        })),
      ),
    ),
  )(
    "Given a status or give back beside take back, cancel, New link, the owner's own status or Close, or removing the person, when both arrive, then the first one at the job decides and there is no deadlock ($button, $name $order)",
    async ({ rival, meetAt, button, order, want }) => {
      const { s, link, cookie } = await taken();
      const pressed = () =>
        button === "status" ? move(link, cookie, "on_the_way") : giveBack(link, cookie);
      const both = [() => rival(s, link), pressed];
      const calls = order === "first" ? both : both.reverse();

      const answers = await (meetAt === "person"
        ? inOrderAtPerson(link, calls)
        : inOrderAtJobRow(db.admin, s.jobId, calls));

      await expectNoCrash(answers);
      expect(statuses(answers)).toEqual(want.answers);
      expect((await linkOf(link))?.end_reason).toBe(want.end);
      expect((await jobOf(s.jobId))?.status).toBe(want.job);
      // Never a second event of one move.
      expect((await movesOf(s.jobId)).length).toBeLessThanOrEqual(1);
    },
  );

  it("Given On my way pressed twice at once, when both arrive, then there is one event and one email", async () => {
    const { s, link, cookie } = await taken();

    const answers = await inOrderAtJobRow(db.admin, s.jobId, [
      () => move(link, cookie, "on_the_way"),
      () => move(link, cookie, "on_the_way"),
    ]);
    await office.outbox.deliverDue();

    await expectNoCrash(answers);
    expect(statuses(answers)).toEqual([303, 303]);
    expect(await movesOf(s.jobId)).toEqual(["on_the_way"]);
    expect(email.sent.filter((one) => one.to === s.customerEmail)).toHaveLength(1);
  });

  it.each([
    { order: "arrived first", want: [303, 409], job: "arrived", end: null },
    { order: "give back first", want: [200, 410], job: "new", end: "given_back" },
  ])(
    "Given Give it back beside I've arrived, when both arrive, then the job is either given back or arrived, never both ($order)",
    async ({ want, job, end }) => {
      const { s, link, cookie } = await taken();
      await move(link, cookie, "on_the_way");
      const both = [() => move(link, cookie, "arrived"), () => giveBack(link, cookie)];

      const answers = await inOrderAtJobRow(
        db.admin,
        s.jobId,
        job === "arrived" ? both : both.reverse(),
      );

      await expectNoCrash(answers);
      expect(statuses(answers)).toEqual(want);
      expect((await jobOf(s.jobId))?.status).toBe(job);
      expect((await linkOf(link))?.end_reason).toBe(end);
      const [kept] = await db.admin`
        select count(*)::int as n from dispatch.hand_backs where job_id = ${s.jobId}`;
      expect(kept?.n).toBe(job === "arrived" ? 0 : 1);
    },
  );
});
