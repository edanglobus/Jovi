// B654 to B656: presses that arrive at once, each on its own connection. The job row is held so their
// order is known; every case runs both ways round. The close (B656) goes through the module's door, as
// its pages come in part B.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md and b656.md, "Lock order and races")
import { randomUUID } from "node:crypto";
import { jobLinkCloseFormSchema, type MadeJobLink } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";
import {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";
import { createDispatchModule } from "../../index";

let db: TestDb;
// The page's own pool: 6 presses at once are 6 connections.
let page: ReturnType<TestDb["app"]>;
let office: ReturnType<TestDb["app"]>;
let closing: ReturnType<typeof createDispatchModule>["jobLinkPage"];
const email = createFakeEmailSender();

beforeAll(async () => {
  db = await startTestDb();
  page = db.app({ db: db.openDb(8) });
  office = db.app({ db: db.openDb(4), email });
  closing = createDispatchModule({
    db: db.openDb(4),
    outbox: office.outbox,
    rateLimits: createMemoryRateLimits(),
    publicApiUrl: "https://api.example.com",
  }).jobLinkPage;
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

/** The form as typed: $150.00 in cash that the tech has, no parts. */
const typed = (change: Record<string, string> = {}) =>
  jobLinkCloseFormSchema.parse({
    amount: "150.00",
    method: "cash",
    paid_to: "tech",
    parts: "",
    tax: "",
    start_tax: "",
    ...change,
  });
type Form = ReturnType<typeof typed>;

/** An arrived job on a link, and its browser's key. */
async function arrived() {
  const { s, link, cookie } = await taken();
  for (const status of ["on_the_way", "arrived"]) {
    expect((await move(link, cookie, status)).status).toBe(303);
  }
  return { s, link, key: cookie.slice(cookie.indexOf("=") + 1) };
}
/** The numbers the check shows, as Close job sends them back. */
async function seenAt(link: Link, key: string, form: Form) {
  const { check } = await closing.checkClose(link.token, key, form);
  if (!check) throw new Error("no check to look at");
  return {
    seen_percent: check.percent,
    seen_total: check.totalCents,
    seen_keep: check.keepCents,
    seen_move: check.moveCents,
  };
}
type Closed = Awaited<ReturnType<typeof closing.close>>;
/** Close job, as a response, so it can stand in the queue beside a route of the office. */
const pressClose = async (
  link: Link,
  key: string,
  form: Form,
  seen: Awaited<ReturnType<typeof seenAt>>,
) => Response.json(await closing.close(link.token, key, form, seen, false));
const closedOf = async (answer: Response | undefined) => (await answer?.json()) as Closed;

const linesOf = async (jobId: string) =>
  (
    await db.admin<{ cents: number }[]>`
      select cents::int as cents from ledger.entries where job_id = ${jobId} order by created_at, id`
  ).map((line) => line.cents);
const closeNotices = async (jobId: string) =>
  (
    await db.admin`
      select count(*)::int as n from messaging.notifications
       where job_id = ${jobId} and category = 'job_closed'`
  )[0]?.n;
/** What a close saved, without its ids and times. */
const savedOf = async (jobId: string) =>
  (
    await db.admin`
      select j.status, j.amount_cents::int as amount, j.payment_method, j.paid_to, j.tech_percent::int as percent,
             j.tech_share_cents::int as tech_share, j.business_share_cents::int as business_share,
             j.tax_basis_points, j.tax_cents::int as tax, j.tech_shares_tax,
             (select jsonb_agg(to_jsonb(p) - array['id', 'business_id', 'job_id', 'created_at', 'updated_at'] order by p.line)
                from jobs.job_parts p where p.job_id = j.id) as parts,
             (select jsonb_agg(jsonb_build_array(e.kind, e.cents, e.tech_id = j.tech_id)) from ledger.entries e
               where e.job_id = j.id) as lines
        from jobs.jobs j where j.id = ${jobId}`
  )[0];

const ownerCloses = (s: Setup) =>
  inOffice(s, "close", {
    result: "done",
    amountCents: 20_000,
    parts: [],
    paymentMethod: "cash",
    paidTo: "tech",
  });

/** The page closed with $150.00 at 45%: they keep $67.50 and give $82.50. */
const pageClosed = { state: "done", ask: null, amount: 15_000, job: "done", lines: [-8_250] };
interface CloseLeft {
  /** What the rival's route answers. */
  office: number;
  state: string;
  ask: string | null;
  /** The amount the page then shows. */
  amount: number | null;
  job: string;
  lines: number[];
}
/** Per rival of Close: what is left when the rival is first at the job, and when it is second. */
const closeRivals: {
  name: string;
  rival: (s: Setup, link: Link) => Response | Promise<Response>;
  meetAt?: "person";
  first: CloseLeft;
  second: CloseLeft;
}[] = [
  {
    name: "the owner's Close",
    rival: ownerCloses,
    first: {
      office: 200,
      state: "done",
      ask: null,
      amount: 20_000,
      job: "done",
      lines: [-11_000],
    },
    second: { office: 409, ...pageClosed },
  },
  {
    name: "take back",
    rival: (s) => inOffice(s, "take-back"),
    first: { office: 200, state: "taken_back", ask: null, amount: null, job: "new", lines: [] },
    second: { office: 409, ...pageClosed },
  },
  {
    name: "cancel",
    rival: (s) => inOffice(s, "cancel", { reason: "Customer changed their mind" }),
    first: { office: 200, state: "canceled", ask: null, amount: null, job: "canceled", lines: [] },
    second: { office: 409, ...pageClosed },
  },
  {
    name: "New link",
    rival: (s, link) => inOffice(s, `links/${link.id}/renew`),
    first: { office: 201, state: "replaced", ask: null, amount: null, job: "arrived", lines: [] },
    second: { office: 409, ...pageClosed },
  },
  {
    name: "a new share",
    rival: (s) =>
      call(s.owner, "PUT", `/v1/jobs/${s.jobId}/percent`, {
        businessId: s.businessId,
        jobPercent: 60,
      }),
    first: { office: 200, state: "taken", ask: "changed", amount: null, job: "arrived", lines: [] },
    second: { office: 409, ...pageClosed },
  },
  {
    name: "removing the person",
    rival: removePerson,
    meetAt: "person",
    // They hold an open job, then an open balance: refused both times.
    first: { office: 409, ...pageClosed },
    second: { office: 409, ...pageClosed },
  },
];

describe("closing on the page (B656)", () => {
  it("Given Close pressed twice at once, when both arrive, then one closes, both show the money, and there is one ledger line and one notice", async () => {
    const { s, link, key } = await arrived();
    const form = typed();
    const seen = await seenAt(link, key, form);

    const answers = await inOrderAtJobRow(db.admin, s.jobId, [
      () => pressClose(link, key, form, seen),
      () => pressClose(link, key, typed({ amount: "20.00" }), seen),
    ]);

    const [first, second] = [await closedOf(answers[0]), await closedOf(answers[1])];
    expect(first.view).toMatchObject({
      state: "done",
      job: null,
      money: { amountCents: 15_000, techShareCents: 6_750, balanceChangeCents: -8_250 },
    });
    expect(second).toEqual(first);
    expect(await linesOf(s.jobId)).toEqual([-8_250]);
    expect(await closeNotices(s.jobId)).toBe(1);
  });

  it.each(
    closeRivals.flatMap(({ first, second, ...rival }) => [
      { ...rival, order: "first", want: first },
      { ...rival, order: "second", want: second },
    ]),
  )(
    "Given Close beside the owner's Close, take back, cancel, New link, a new share or removing the person, when both arrive, then the first one at the job decides and there is no deadlock ($name $order)",
    async ({ rival, meetAt, order, want }) => {
      const { s, link, key } = await arrived();
      const form = typed();
      const seen = await seenAt(link, key, form);
      const both = [() => rival(s, link), () => pressClose(link, key, form, seen)];
      const calls = order === "first" ? both : both.reverse();

      const answers = await (meetAt === "person"
        ? inOrderAtPerson(link, calls)
        : inOrderAtJobRow(db.admin, s.jobId, calls));

      await expectNoCrash(answers);
      const [office, onPage] = order === "first" ? answers : answers.reverse();
      const { view, ask } = await closedOf(onPage);
      expect({
        office: office?.status,
        state: view.state,
        ask,
        amount: view.money?.amountCents ?? null,
        job: (await jobOf(s.jobId))?.status,
        lines: await linesOf(s.jobId),
      }).toEqual(want);
    },
  );

  it("Given the owner changed the share after the check, when Close is pressed, then it asks again with the new numbers, and nothing is saved; pressed again, it closes", async () => {
    const { s, link, key } = await arrived();
    const form = typed({ parts: "12.00" });
    const seen = await seenAt(link, key, form);
    const afterCheck = await jobOf(s.jobId);
    await ok(
      call(s.owner, "PUT", `/v1/jobs/${s.jobId}/percent`, {
        businessId: s.businessId,
        jobPercent: 50,
      }),
    );

    const asked = await closing.close(link.token, key, form, seen, false);
    const afterAsk = { job: await jobOf(s.jobId), lines: await linesOf(s.jobId) };
    const again = await seenAt(link, key, form);
    const closed = await closing.close(link.token, key, form, again, false);

    expect(afterCheck?.status).toBe("arrived");
    expect(asked.ask).toBe("changed");
    expect(asked.check).toMatchObject({ percent: 50, keepCents: 8_100, moveCents: -6_900 });
    expect(afterAsk).toEqual({ job: { status: "arrived", tech_id: link.techId }, lines: [] });
    expect(closed.view.state).toBe("done");
    expect(await linesOf(s.jobId)).toEqual([-6_900]);
  });

  it("Given the same job and amounts, when it is closed on the page or in the app, then the job, its parts and the ledger line are the same but for who closed it", async () => {
    const [onPage, inApp] = [await arrived(), await arrived()];
    for (const { s } of [onPage, inApp]) {
      await db.admin`
        update identity.businesses set tech_shares_tax = true where id = ${s.businessId}`;
      await db.admin`update jobs.jobs set tax_basis_points = 825 where id = ${s.jobId}`;
    }
    const form = typed({ parts: "12.00", tax: "8.25", start_tax: "825" });
    const seen = await seenAt(onPage.link, onPage.key, form);

    await closing.close(onPage.link.token, onPage.key, form, seen, false);
    await ok(
      inOffice(inApp.s, "close", {
        result: "done",
        amountCents: 15_000,
        parts: [{ name: "Parts", quantity: 1, costCents: 1_200, paidBy: "tech" }],
        paymentMethod: "cash",
        paidTo: "tech",
        taxBasisPoints: 825,
      }),
    );

    const saved = await savedOf(onPage.s.jobId);
    expect(saved).toMatchObject({ status: "done", amount: 15_000, tax: 1_238 });
    expect(saved).toEqual(await savedOf(inApp.s.jobId));
    const [by] = await db.admin`
      select closed_by from jobs.jobs where id = ${onPage.s.jobId}`;
    expect(by?.closed_by).toBe(onPage.link.techId);
  });
});
