// Spec: agent-os/specs/2026-12-15-1735-drop-job-settled (B162). The owner fixes a settled job
// through the real routes: close job, close week, correct amount, balances, settlement.
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512557${String(1000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = (
  app: App,
  bearer: string,
  method: string,
  path: string,
  body?: unknown,
  key?: string,
) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const post = (app: App, bearer: string, path: string, body: unknown, key?: string) =>
  send(app, bearer, "POST", path, body, key);
const get = (app: App, bearer: string, path: string) => send(app, bearer, "GET", path);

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

/** A business with its owner. */
async function business(name: string) {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name,
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  return { businessId, owner: { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer } };
}

/** An owner and one tech who joined by invite. */
async function shop() {
  const { businessId, owner } = await business("Lone Star Locks");
  const tech = await person();
  const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(owner.app, owner.bearer, "/v1/invites", {
    businessId,
    phone: `+${phone[0]?.phone}`,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
  expect(joined.status).toBe(200);
  const ann: Person = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, owner, ann };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A job Ann did and closed done for the amount, then the owner closed her week. */
async function settledJob(s: Shop, amountCents = 20_000) {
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
  const closed = await post(
    s.ann.app,
    s.ann.bearer,
    `/v1/jobs/${jobId}/close`,
    { businessId: s.businessId, result: "done", amountCents, parts: [], paymentMethod: "card" },
    randomUUID(),
  );
  expect(closed.status, await closed.clone().text()).toBe(200);
  const week = await post(
    s.owner.app,
    s.owner.bearer,
    "/v1/settlements",
    { businessId: s.businessId, techId: s.ann.userId },
    randomUUID(),
  );
  expect(week.status, await week.clone().text()).toBe(201);
  const { settlement } = (await week.json()) as {
    settlement: { id: string; amountCents: number; entryCount: number };
  };
  return { jobId, settlement };
}

const correct = (s: Shop, caller: Person, jobId: string, amountCents: number, key = randomUUID()) =>
  post(
    caller.app,
    caller.bearer,
    `/v1/jobs/${jobId}/correct-amount`,
    { businessId: s.businessId, amountCents },
    key,
  );

const techShare = async (jobId: string) => {
  const [job] = await db.admin`select tech_share_cents from jobs.jobs where id = ${jobId}`;
  return Number(job?.tech_share_cents);
};

const correctionRows = async (jobId: string) => {
  const [row] = await db.admin`
    select count(*)::int as n from ledger.entries where job_id = ${jobId} and kind = 'correction'`;
  return row?.n as number;
};

const balanceOf = async (s: Shop) => {
  const response = await get(
    s.owner.app,
    s.owner.bearer,
    `/v1/balances?businessId=${s.businessId}`,
  );
  const { balances } = (await response.json()) as {
    balances: { techId: string; balanceCents: number }[];
  };
  return balances.find((b) => b.techId === s.ann.userId)?.balanceCents;
};

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

describe("owner corrects a settled job through POST /v1/jobs/{jobId}/correct-amount", () => {
  it('given a done job whose entry the owner settled with "Close week", when the owner corrects its amount, then the answer is 200 with the new amount and correctionCents equal to the new tech share minus the old one', async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const before = await techShare(jobId);

    const response = await correct(s, s.owner, jobId, 30_000);

    expect(response.status, await response.clone().text()).toBe(200);
    const answer = (await response.json()) as {
      close: { money: { amountCents: number } };
      correctionCents: number;
    };
    expect(answer.close.money.amountCents).toBe(30_000);
    expect(answer.correctionCents).toBe((await techShare(jobId)) - before);
    expect(answer.correctionCents).not.toBe(0);
  });

  it("given a settled job corrected, when the owner reads balances, then the tech's balance is the correction cents", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);

    const response = await correct(s, s.owner, jobId, 30_000);

    const { correctionCents } = (await response.json()) as { correctionCents: number };
    expect(await balanceOf(s)).toBe(correctionCents);
  });

  it("given a settled job corrected, when the owner opens the old settlement, then its amount and entry count are as before", async () => {
    const s = await shop();
    const { jobId, settlement } = await settledJob(s, 20_000);
    await correct(s, s.owner, jobId, 30_000);

    const response = await get(
      s.owner.app,
      s.owner.bearer,
      `/v1/settlements/${settlement.id}?businessId=${s.businessId}`,
    );

    expect(response.status, await response.clone().text()).toBe(200);
    const opened = (await response.json()) as {
      settlement: { amountCents: number; entryCount: number };
      entries: unknown[];
    };
    expect(opened.settlement.amountCents).toBe(settlement.amountCents);
    expect(opened.settlement.entryCount).toBe(settlement.entryCount);
    expect(opened.entries).toHaveLength(settlement.entryCount);
  });

  it("given a settled job corrected, when the same request is sent again with the same idempotency key, then the answer is the same and no second correction is written", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const key = randomUUID();
    const first = await correct(s, s.owner, jobId, 30_000, key);

    const again = await correct(s, s.owner, jobId, 30_000, key);

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect(await correctionRows(jobId)).toBe(1);
  });
});

describe("permissions on correcting a settled job", () => {
  it("given a tech (no job.change_amount_after_close), when they correct a settled job, then the answer is 403 permission_denied and nothing changes", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const before = await techShare(jobId);

    const response = await correct(s, s.ann, jobId, 30_000);

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
    expect(await techShare(jobId)).toBe(before);
    expect(await correctionRows(jobId)).toBe(0);
  });

  it("given another business's owner, when they correct the settled job with their own business id, then the answer is 404 not_found and nothing changes", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const other = await business("Other Locks");
    const before = await techShare(jobId);

    const response = await post(
      other.owner.app,
      other.owner.bearer,
      `/v1/jobs/${jobId}/correct-amount`,
      { businessId: other.businessId, amountCents: 30_000 },
      randomUUID(),
    );

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(await techShare(jobId)).toBe(before);
    expect(await correctionRows(jobId)).toBe(0);
  });
});
