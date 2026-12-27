// B663 part a: a link for anyone, two calls at once, each on its own connection. The row they meet at is
// held so their order is known; every pair runs both ways round.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md ("Lock order and races")
import { randomUUID } from "node:crypto";
import type { ApiError, MadeOpenLink } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

let db: TestDb;
let page: ReturnType<TestDb["app"]>;
let office: ReturnType<TestDb["app"]>;

beforeAll(async () => {
  db = await startTestDb();
  page = db.app({ db: db.openDb(6) });
  office = db.app({ db: db.openDb(4) });
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512551${String(1000 + phoneCount++).padStart(4, "0")}`;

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
  await ok(
    call(owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId,
      phone: nextPhone(),
      customerName: "Carla",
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
    owner,
    tech: { id: techId, bearer: (await db.tokenFor(techId)).bearer },
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const make = (s: Setup) =>
  call(s.owner, "POST", `/v1/jobs/${s.jobId}/open-link`, {
    businessId: s.businessId,
    techPercent: 40,
  });
async function linked() {
  const s = await setup();
  const { url, openLink } = await ok<MadeOpenLink>(make(s), 201);
  return { s, id: openLink.id, path: url.slice(url.lastIndexOf("/j/")) };
}
type Linked = Awaited<ReturnType<typeof linked>>;

/** Opens the link in a new browser; answers its cookie header. */
async function opened({ path }: Linked) {
  const response = await page.request(path);
  const [pair = ""] = (response.headers.getSetCookie()[0] ?? "").split(";");
  expect(pair, `cookie of a ${response.status}`).toMatch(/^__Secure-jl_[0-9a-f]{16}=/);
  return pair;
}
const press = ({ path }: Linked, button: string, cookie: string, body = "") =>
  page.request(`${path}/${button}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie },
    body,
  });
const ask = (link: Linked, cookie: string, phone = nextPhone()) =>
  press(link, "ask", cookie, new URLSearchParams({ name: "Sam", phone }).toString());

/** Calls that meet at the link's row, in this order. */
const inOrderAtLink = async (link: Linked, calls: Parameters<typeof inOrderAtRow>[2]) => {
  const answers = await inOrderAtRow(
    db.admin,
    (tx) => tx`select 1 from dispatch.open_links where id = ${link.id} for update`,
    calls,
  );
  await expectNoCrash(answers);
  return answers.map((answer) => answer.status);
};
const asksOf = async (link: Linked) =>
  (
    await db.admin`
      select count(*)::int as saved, count(withdrawn_at)::int as withdrawn
        from dispatch.link_asks where open_link_id = ${link.id}`
  )[0];
const endOf = async (link: Linked) =>
  (await db.admin`select end_reason from dispatch.open_links where id = ${link.id}`)[0]?.end_reason;
const fillTo = (link: Linked, count: number) =>
  db.admin`
    insert into dispatch.link_asks (business_id, open_link_id, name, phone, cookie_hash)
    select ${link.s.businessId}, ${link.id}, 'Lee', '+1512550' || (1000 + n), sha256(convert_to('b' || n, 'UTF8'))
      from generate_series(1, ${count}::int) n`;
const tidy = () => db.admin`select dispatch.tidy_open_links(100)`;

const same =
  "Given two asks at once at 19, two from one browser, or an ask beside stop, take, withdraw or the clean-up, when both arrive, then the rules above hold and there is no deadlock";

describe("a link for anyone, two at once", () => {
  it(`${same} (two at 19)`, async () => {
    const link = await linked();
    await fillTo(link, 19);
    const [first, second] = [await opened(link), await opened(link)];

    const answers = await inOrderAtLink(link, [() => ask(link, first), () => ask(link, second)]);

    expect(answers).toEqual([303, 409]);
    expect(await asksOf(link)).toEqual({ saved: 20, withdrawn: 0 });
  });

  it(`${same} (two from one browser)`, async () => {
    const link = await linked();
    const cookie = await opened(link);

    const answers = await inOrderAtLink(link, [() => ask(link, cookie), () => ask(link, cookie)]);

    expect(answers).toEqual([303, 303]);
    expect(await asksOf(link)).toEqual({ saved: 1, withdrawn: 0 });
  });

  it(`${same} (stop)`, async () => {
    const stop = ({ s }: Linked) =>
      call(s.owner, "POST", `/v1/jobs/${s.jobId}/open-link/stop`, { businessId: s.businessId });
    const [stopFirst, askFirst] = [await linked(), await linked()];
    const cookies = [await opened(stopFirst), await opened(askFirst)] as const;

    const refused = await inOrderAtLink(stopFirst, [
      () => stop(stopFirst),
      () => ask(stopFirst, cookies[0]),
    ]);
    const saved = await inOrderAtLink(askFirst, [
      () => ask(askFirst, cookies[1]),
      () => stop(askFirst),
    ]);

    expect([refused, saved]).toEqual([
      [200, 410],
      [303, 200],
    ]);
    expect([await asksOf(stopFirst), await asksOf(askFirst)]).toMatchObject([
      { saved: 0 },
      { saved: 1 },
    ]);
    expect([await endOf(stopFirst), await endOf(askFirst)]).toEqual(["stopped", "stopped"]);
  });

  it(`${same} (take)`, async () => {
    const take = ({ s }: Linked) =>
      call(s.tech.bearer, "POST", `/v1/jobs/${s.jobId}/accept`, { businessId: s.businessId });
    const start = async () => {
      const link = await linked();
      const { businessId, jobId, owner, tech } = link.s;
      await ok(
        call(owner, "POST", `/v1/jobs/${jobId}/offers`, { businessId, techIds: [tech.id] }),
        201,
      );
      return link;
    };
    const [takeFirst, askFirst] = [await start(), await start()];
    const cookies = [await opened(takeFirst), await opened(askFirst)] as const;

    const refused = await inOrderAtLink(takeFirst, [
      () => take(takeFirst),
      () => ask(takeFirst, cookies[0]),
    ]);
    const saved = await inOrderAtLink(askFirst, [
      () => ask(askFirst, cookies[1]),
      () => take(askFirst),
    ]);

    expect([refused, saved]).toEqual([
      [200, 409],
      [303, 200],
    ]);
    expect([await asksOf(takeFirst), await asksOf(askFirst)]).toMatchObject([
      { saved: 0 },
      { saved: 1 },
    ]);
    expect([await endOf(takeFirst), await endOf(askFirst)]).toEqual([
      "someone_else",
      "someone_else",
    ]);
  });

  it(`${same} (withdraw)`, async () => {
    const [withdrawFirst, askFirst] = [await linked(), await linked()];
    const cookies = [await opened(withdrawFirst), await opened(askFirst)] as const;

    const early = await inOrderAtLink(withdrawFirst, [
      () => press(withdrawFirst, "withdraw", cookies[0]),
      () => ask(withdrawFirst, cookies[0]),
    ]);
    const late = await inOrderAtLink(askFirst, [
      () => ask(askFirst, cookies[1]),
      () => press(askFirst, "withdraw", cookies[1]),
    ]);

    // Nothing to withdraw yet: the form as it is.
    expect([early, late]).toEqual([
      [200, 303],
      [303, 303],
    ]);
    expect([await asksOf(withdrawFirst), await asksOf(askFirst)]).toEqual([
      { saved: 1, withdrawn: 0 },
      { saved: 1, withdrawn: 1 },
    ]);
  });

  // The clean-up never waits: it leaves a link someone holds for its next run.
  it(`${same} (the clean-up)`, async () => {
    const link = await linked();
    await fillTo(link, 3);
    const cookies = [await opened(link), await opened(link)] as const;
    await db.admin`update dispatch.open_links set ends_at = now() - interval '1 minute' where id = ${link.id}`;

    const [first, , second] = await Promise.all([
      ask(link, cookies[0]),
      tidy(),
      ask(link, cookies[1]),
    ]);
    await tidy();
    const ended = [await endOf(link), await asksOf(link)];
    await db.admin`update dispatch.open_links set ended_at = now() - interval '168 hours' where id = ${link.id}`;
    const [third] = await Promise.all([ask(link, cookies[0]), tidy()]);
    await tidy();

    expect([first, second, third].map((answer) => answer.status)).toEqual([410, 410, 410]);
    expect(ended).toEqual(["ran_out", { saved: 3, withdrawn: 0 }]);
    expect(await asksOf(link)).toEqual({ saved: 0, withdrawn: 0 });
  });

  it("Given two open links asked at once with two keys, when both arrive, then one is made and the other is 409", async () => {
    const s = await setup();

    const answers = await inOrderAtJobRow(db.admin, s.jobId, [() => make(s), () => make(s)]);

    await expectNoCrash(answers);
    const [, second] = answers as [Response, Response];
    expect(answers.map((answer) => answer.status)).toEqual([201, 409]);
    expect(((await second.json()) as ApiError).error.code).toBe("open_link_exists");
    const [row] = await db.admin`
      select count(*)::int as n from dispatch.open_links where job_id = ${s.jobId}`;
    expect(row?.n).toBe(1);
  });
});
