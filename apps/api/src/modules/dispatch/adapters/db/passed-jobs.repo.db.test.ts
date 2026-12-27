// B661 part a: two presses at once, each on its own connection. A held row makes their order known.
// Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md, "Races" and "Lock order")
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { MadeJobLink } from "@jovi/shared";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

let db: TestDb;
let app: ReturnType<TestDb["app"]>;
// The close of a business runs beside the gate, which keeps both admin connections busy.
let closer: postgres.Sql;

beforeAll(async () => {
  db = await startTestDb();
  app = db.app({ db: db.openDb(8) });
  // biome-ignore lint/style/noProcessEnv: the harness takes its url from here too.
  closer = postgres(process.env.TEST_DATABASE_URL as string, {
    database: db.name,
    max: 1,
    onnotice: () => undefined,
  });
}, 120_000);

afterAll(async () => {
  await closer?.end({ timeout: 5 });
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512552${String(1000 + phoneCount++).padStart(4, "0")}`;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const call = (bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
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
/** The status and, for a refusal, its code. */
const said = async (response: Response) =>
  response.ok
    ? `${response.status}`
    : `${response.status} ${((await response.clone().json()) as { error: { code: string } }).error.code}`;

async function shop() {
  const userId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  await ok(
    call((await db.tokenFor(userId)).bearer, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  return { businessId, userId, bearer: (await db.tokenFor(userId)).bearer };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A job of `sender` accepted by link, with the code made in that browser. */
async function passing(sender: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${sender.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await ok(
    call(sender.bearer, "POST", "/v1/jobs", {
      id: jobId,
      businessId: sender.businessId,
      phone: nextPhone(),
      customerName: "Carla",
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    }),
    201,
  );
  const outside = nextPhone();
  const made = await ok<MadeJobLink>(
    call(sender.bearer, "POST", `/v1/jobs/${jobId}/links`, {
      businessId: sender.businessId,
      name: "Rosa",
      phone: outside,
      techPercent: 40,
    }),
    201,
  );
  const token = made.url.slice(made.url.lastIndexOf("/") + 1);
  const cookiesOf = (response: Response) =>
    response.headers
      .getSetCookie()
      .map((line) => line.split(";")[0])
      .join("; ");
  const opened = await app.request(`/j/${token}`);
  const accepted = await app.request(`/j/${token}/accept`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookiesOf(opened) },
    body: `digits=${outside.slice(-4)}`,
  });
  expect(accepted.status).toBe(303);
  const cookie = cookiesOf(accepted) || cookiesOf(opened);
  const code = randomBytes(32).toString("base64url");
  await db.admin`select dispatch.make_pass_code(decode(${sha(token)}, 'hex'),
    decode(${sha(cookie.slice(cookie.indexOf("=") + 1))}, 'hex'), decode(${sha(code)}, 'hex'))`;
  return { jobId, token, cookie, code, linkId: made.link.id };
}
type Passed = Awaited<ReturnType<typeof passing>>;

const take = (who: Shop, code: string) =>
  call(who.bearer, "POST", "/v1/passed-jobs/take", { code, businessId: who.businessId });
const copiesOf = async (jobId: string) =>
  (await db.admin`select count(*)::int as n from dispatch.passes where job_id = ${jobId}`)[0]?.n;

const rivals = {
  "On my way": (_: Shop, passed: Passed) =>
    app.request(`/j/${passed.token}/status`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: passed.cookie },
      body: "status=on_the_way",
    }),
  "take back": (sender: Shop, passed: Passed) =>
    call(sender.bearer, "POST", `/v1/jobs/${passed.jobId}/take-back`, {
      businessId: sender.businessId,
    }),
  cancel: (sender: Shop, passed: Passed) =>
    call(sender.bearer, "POST", `/v1/jobs/${passed.jobId}/cancel`, {
      businessId: sender.businessId,
      reason: "Customer left",
    }),
  "New link": (sender: Shop, passed: Passed) =>
    call(sender.bearer, "POST", `/v1/jobs/${passed.jobId}/links/${passed.linkId}/renew`, {
      businessId: sender.businessId,
    }),
};
const late = {
  "On my way": "409 job_started",
  "take back": "409 code_ended",
  cancel: "409 code_ended",
  "New link": "409 code_ended",
};

describe("two at once", () => {
  it("Given two takes of one code by two businesses at once, when both arrive, then one has the job and the other gets `code_ended`", async () => {
    const [sender, one, two] = [await shop(), await shop(), await shop()];
    const passed = await passing(sender);

    const answers = await inOrderAtJobRow(db.admin, passed.jobId, [
      () => take(one, passed.code),
      () => take(two, passed.code),
    ]);

    await expectNoCrash(answers);
    expect(await Promise.all(answers.map(said))).toEqual(["201", "409 code_ended"]);
    expect(await copiesOf(passed.jobId)).toBe(1);
  });

  describe.each(Object.keys(rivals) as (keyof typeof rivals)[])("a take beside %s", (name) => {
    const title = `Given a take beside On my way, take back, cancel or New link, when both arrive, then the first at the sender's job decides, and there is no deadlock (${name})`;

    it(`${title}, take first`, async () => {
      const [sender, receiver] = [await shop(), await shop()];
      const passed = await passing(sender);

      const answers = await inOrderAtJobRow(db.admin, passed.jobId, [
        () => take(receiver, passed.code),
        () => rivals[name](sender, passed),
      ]);

      await expectNoCrash(answers);
      expect(answers[0]?.status).toBe(201);
      expect(await copiesOf(passed.jobId)).toBe(1);
      const [job] = await db.admin`select status from jobs.jobs where id = ${passed.jobId}`;
      // The page stops by itself once the job is in a business; the sender's own presses still work.
      expect(job?.status).toBe(
        { "On my way": "accepted", "take back": "new", cancel: "canceled", "New link": "accepted" }[
          name
        ],
      );
    });

    it(`${title}, take second`, async () => {
      const [sender, receiver] = [await shop(), await shop()];
      const passed = await passing(sender);

      const answers = await inOrderAtJobRow(db.admin, passed.jobId, [
        () => rivals[name](sender, passed),
        () => take(receiver, passed.code),
      ]);

      await expectNoCrash(answers);
      expect(await said(answers[1] as Response)).toBe(late[name]);
      expect(await copiesOf(passed.jobId)).toBe(0);
    });
  });

  const besideClose =
    "Given a take beside closing the receiver's business, when both arrive, then no copy is left in a closed business";
  const close = (sql: postgres.Sql | postgres.TransactionSql, { businessId, userId }: Shop) =>
    sql`select identity.close_business(${businessId}, ${userId}, now())`;

  it(`${besideClose} (take first)`, async () => {
    const [sender, receiver] = [await shop(), await shop()];
    const passed = await passing(sender);

    // Held at the sender's job the take already holds its business, so the close waits for it.
    const answers = await inOrderAtJobRow(db.admin, passed.jobId, [
      () => take(receiver, passed.code),
      async () => {
        await close(closer, receiver);
        return new Response(null, { status: 200 });
      },
    ]);

    await expectNoCrash(answers);
    expect(answers[0]?.status).toBe(201);
    // The close ends this copy in part b; in part a it stays (a known limit in b661.md).
    expect(await copiesOf(passed.jobId)).toBe(1);
  });

  it(`${besideClose} (close first)`, async () => {
    const [sender, receiver] = [await shop(), await shop()];
    const passed = await passing(sender);

    // The close itself is the gate: it is saved once the take waits for it.
    const [answer] = await inOrderAtRow(db.admin, (tx) => close(tx, receiver), [
      () => take(receiver, passed.code),
    ]);

    expect(await said(answer as Response)).toBe("404 not_found");
    expect(await copiesOf(passed.jobId)).toBe(0);
  });

  it("Given A passes to B while B passes to A, when both arrive, then both work", async () => {
    const [a, b] = [await shop(), await shop()];
    const fromA = await passing(a);
    const fromB = await passing(b);

    const answers = await Promise.all([take(b, fromA.code), take(a, fromB.code)]);

    await expectNoCrash(answers);
    expect(await Promise.all(answers.map(said))).toEqual(["201", "201"]);
  });
});
