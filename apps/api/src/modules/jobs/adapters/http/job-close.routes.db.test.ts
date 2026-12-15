// Spec: agent-os/specs/2026-12-15-0059-idempotency-cleanup (acceptance "Two sends of one key").
// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (acceptance "Stored answers").
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  expectNoCrash,
  inOrderAtJobRow,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512556${String(8000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (app: App, bearer: string, path: string, body: unknown, key?: string) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** An owner and one tech who joined by invite. The tech gets a second pool: the app's retry. */
async function shop() {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerCaller: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const tech = await person();
  const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(ownerCaller.app, ownerCaller.bearer, "/v1/invites", {
    businessId,
    phone: `+${phone[0]?.phone}`,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
  expect(joined.status).toBe(200);
  const bearer = (await db.tokenFor(tech.userId)).bearer;
  const ann: Person = { ...tech, bearer };
  const annAgain: Person = { ...tech, bearer, app: db.app({ db: db.openDb(2) }) };
  return { businessId, owner: ownerCaller, ann, annAgain };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A job given to Ann and moved on the way, then arrived. */
async function arrivedJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const assigned = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: s.ann.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await post(s.ann.app, s.ann.bearer, `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return jobId;
}

const closeBody = (s: Shop, amountCents: number) => ({
  businessId: s.businessId,
  result: "done",
  amountCents,
  parts: [],
  paymentMethod: "cash",
});

const close = (s: Shop, caller: Person, jobId: string, key: string, amountCents: number) =>
  post(caller.app, caller.bearer, `/v1/jobs/${jobId}/close`, closeBody(s, amountCents), key);

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

/** What the database kept: the job's status and amount, its ledger moves, the key's rows. */
async function kept(s: Shop, jobId: string, key: string) {
  const [job] = await db.admin`select status, amount_cents from jobs.jobs where id = ${jobId}`;
  const [moves] = await db.admin`
    select count(*)::int as n from ledger.entries where job_id = ${jobId} and kind = 'job'`;
  const [keys] = await db.admin`
    select count(*)::int as n from platform.idempotency_keys
     where business_id = ${s.businessId} and user_id = ${s.ann.userId} and key = ${key}`;
  return {
    status: job?.status,
    amountCents: Number(job?.amount_cents),
    ledgerMoves: moves?.n,
    keyRows: keys?.n,
  };
}

describe("two sends of one key against the real database", () => {
  it("given an arrived job and two closes with the same key and body held at the job row, when the row is let go, then both get 200 with the same answer, the job is closed once, it has one ledger move and the key has one row", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();

    const [first, second] = (await inOrderAtJobRow(db.admin, jobId, [
      () => close(s, s.ann, jobId, key, 20_000),
      () => close(s, s.annAgain, jobId, key, 20_000),
    ])) as [Response, Response];

    await expectNoCrash([first, second]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(await second.json()).toEqual(await first.json());
    expect(await kept(s, jobId, key)).toEqual({
      status: "done",
      amountCents: 20_000,
      ledgerMoves: 1,
      keyRows: 1,
    });
  });

  it("given an arrived job, when two closes with the same key and body start at the same time in 20 rounds (a new job and key each round), then every round gives two 200 with the same answer, one close and one ledger move, and no 500", async () => {
    const s = await shop();
    const rounds: { jobId: string; key: string; answers: Response[] }[] = [];

    for (let round = 0; round < 20; round++) {
      const jobId = await arrivedJob(s);
      const key = randomUUID();
      const answers = await Promise.all([
        close(s, s.ann, jobId, key, 20_000),
        close(s, s.annAgain, jobId, key, 20_000),
      ]);
      rounds.push({ jobId, key, answers });
    }

    for (const { jobId, key, answers } of rounds) {
      await expectNoCrash(answers);
      const [first, second] = answers as [Response, Response];
      expect([first.status, second.status]).toEqual([200, 200]);
      expect(await second.json()).toEqual(await first.json());
      expect(await kept(s, jobId, key)).toMatchObject({ status: "done", ledgerMoves: 1 });
    }
  }, 60_000);

  it("given an arrived job and two closes with the same key but other amounts held at the job row, when the row is let go, then the first gets 200 and the second gets 409 idempotency_key_reused, and the job keeps the first amount", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();

    const [first, second] = (await inOrderAtJobRow(db.admin, jobId, [
      () => close(s, s.ann, jobId, key, 20_000),
      () => close(s, s.annAgain, jobId, key, 25_000),
    ])) as [Response, Response];

    await expectNoCrash([first, second]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await codeOf(second)).toBe("idempotency_key_reused");
    expect(await kept(s, jobId, key)).toMatchObject({ status: "done", amountCents: 20_000 });
  });
});

// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185), "Stored answers". An answer
// saved before B185 has no `number`; keys live 24 hours, so a retry in that window must still work.
const correct = (s: Shop, jobId: string, key: string, amountCents: number) =>
  post(
    s.owner.app,
    s.owner.bearer,
    `/v1/jobs/${jobId}/correct-amount`,
    { businessId: s.businessId, amountCents },
    key,
  );

/** The job's saved number, read as the superuser. */
async function numberOf(jobId: string) {
  const [job] = await db.admin`select number from jobs.jobs where id = ${jobId}`;
  return Number(job?.number);
}

/** Makes a stored answer look like one saved before B185: its job has no number. */
async function dropStoredNumber(s: Shop, userId: string, key: string) {
  await db.admin`
    update platform.idempotency_keys set answer = answer #- '{job,number}'
     where business_id = ${s.businessId} and user_id = ${userId} and key = ${key}`;
}

const jobNumberOf = async (response: Response) =>
  ((await response.clone().json()) as { job: { number?: number } }).job.number;

describe("stored answers carry the job number", () => {
  it("given a close answer stored before this change (no `number`), when the same key is sent again, then the answer carries the job's number", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    expect((await close(s, s.ann, jobId, key, 20_000)).status).toBe(200);
    await dropStoredNumber(s, s.ann.userId, key);

    const again = await close(s, s.annAgain, jobId, key, 20_000);

    await expectNoCrash([again]);
    expect(again.status).toBe(200);
    expect(await jobNumberOf(again)).toBe(await numberOf(jobId));
  });

  it("given a correct answer stored before this change (no `number`), when the same key is sent again, then the answer carries the job's number", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    expect((await close(s, s.ann, jobId, randomUUID(), 20_000)).status).toBe(200);
    const key = randomUUID();
    expect((await correct(s, jobId, key, 25_000)).status).toBe(200);
    await dropStoredNumber(s, s.owner.userId, key);

    const again = await correct(s, jobId, key, 25_000);

    await expectNoCrash([again]);
    expect(again.status).toBe(200);
    expect(await jobNumberOf(again)).toBe(await numberOf(jobId));
  });

  it("given a close answer stored with `number`, when the same key is sent again, then the same answer comes back", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const first = await close(s, s.ann, jobId, key, 20_000);

    const again = await close(s, s.annAgain, jobId, key, 20_000);

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await jobNumberOf(first)).toBe(await numberOf(jobId));
    expect(await again.json()).toEqual(await first.json());
  });
});
