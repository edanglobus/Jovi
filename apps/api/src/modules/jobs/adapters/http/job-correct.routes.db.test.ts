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
async function settledJob(s: Shop, amountCents = 20_000, parts: unknown[] = []) {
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
    { businessId: s.businessId, result: "done", amountCents, parts, paymentMethod: "card" },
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

const REASON = "Customer paid for a second lock";

const correct = (
  s: Shop,
  caller: Person,
  jobId: string,
  amountCents: number,
  key = randomUUID(),
  reason = REASON,
) =>
  post(
    caller.app,
    caller.bearer,
    `/v1/jobs/${jobId}/correct-amount`,
    { businessId: s.businessId, amountCents, reason },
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
      { businessId: other.businessId, amountCents: 30_000, reason: REASON },
      randomUUID(),
    );

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(await techShare(jobId)).toBe(before);
    expect(await correctionRows(jobId)).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-18-2310-correction-parts-confirm (B78)
describe("owner corrects below the parts cost on a real database", () => {
  /** $40 of parts: $20 the tech paid, $20 the business paid. */
  const parts = [
    { name: "Cylinder", quantity: 1, costCents: 2_000, paidBy: "tech" },
    { name: "Strike", quantity: 1, costCents: 2_000, paidBy: "business" },
  ];
  const amountOf = async (jobId: string) => {
    const [job] = await db.admin`select amount_cents from jobs.jobs where id = ${jobId}`;
    return Number(job?.amount_cents);
  };
  const auditRows = async (jobId: string) => {
    const [row] = await db.admin`select count(*)::int as n from audit.log where row_id = ${jobId}`;
    return row?.n as number;
  };
  const confirmed = (
    s: Shop,
    caller: Person,
    jobId: string,
    amountCents: number,
    key = randomUUID(),
  ) =>
    post(
      caller.app,
      caller.bearer,
      `/v1/jobs/${jobId}/correct-amount`,
      { businessId: s.businessId, amountCents, confirmPartsAboveAmount: true, reason: REASON },
      key,
    );

  it("Given a done job whose parts cost more than the new amount and no confirm, when the owner corrects the amount, then it is refused with 409 `parts_above_amount_not_confirmed` and nothing is written (no correction entry, no audit row, amount unchanged)", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000, parts);
    const auditBefore = await auditRows(jobId);

    const response = await correct(s, s.owner, jobId, 3_000);

    expect(response.status, await response.clone().text()).toBe(409);
    expect(await codeOf(response)).toBe("parts_above_amount_not_confirmed");
    expect(await correctionRows(jobId)).toBe(0);
    expect(await auditRows(jobId)).toBe(auditBefore);
    expect(await amountOf(jobId)).toBe(20_000);
  });

  it("Given a done job whose parts cost more than the new amount and `confirmPartsAboveAmount: true`, when the owner corrects the amount, then it is saved, the loss is shared by percent and a correction entry is written", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000, parts);

    const response = await confirmed(s, s.owner, jobId, 3_000);

    expect(response.status, await response.clone().text()).toBe(200);
    const answer = (await response.json()) as {
      close: { money: { amountCents: number; techShareCents: number; businessShareCents: number } };
    };
    expect(answer.close.money.amountCents).toBe(3_000);
    expect(answer.close.money.techShareCents + answer.close.money.businessShareCents).toBe(3_000);
    expect(await amountOf(jobId)).toBe(3_000);
    expect(await correctionRows(jobId)).toBe(1);
  });

  it("Given a refused correction for missing confirm, when the same Idempotency-Key is sent again with the confirm, then the job is corrected once (one correction entry)", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000, parts);
    const key = randomUUID();
    const refused = await correct(s, s.owner, jobId, 3_000, key);

    const first = await confirmed(s, s.owner, jobId, 3_000, key);
    const again = await confirmed(s, s.owner, jobId, 3_000, key);

    expect(refused.status, await refused.clone().text()).toBe(409);
    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await correctionRows(jobId)).toBe(1);
  });

  it("Given a tech (no `job.change_amount_after_close`), when they send a correction with the confirm, then it is 403 `permission_denied`", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000, parts);

    const response = await confirmed(s, s.ann, jobId, 3_000);

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
    expect(await correctionRows(jobId)).toBe(0);
  });

  it("Given an owner of business A, when they correct business B's job with the confirm, then it is 404 `not_found`", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000, parts);
    const other = await business("Other Locks");

    const response = await post(
      other.owner.app,
      other.owner.bearer,
      `/v1/jobs/${jobId}/correct-amount`,
      {
        businessId: other.businessId,
        amountCents: 3_000,
        confirmPartsAboveAmount: true,
        reason: REASON,
      },
      randomUUID(),
    );

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(await amountOf(jobId)).toBe(20_000);
  });

  it("Given a job in another business, when the owner corrects below its parts without a confirm, then it is 404 `not_found` and nothing leaks", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000, parts);
    const other = await business("Other Locks");

    const response = await post(
      other.owner.app,
      other.owner.bearer,
      `/v1/jobs/${jobId}/correct-amount`,
      { businessId: other.businessId, amountCents: 3_000, reason: REASON },
      randomUUID(),
    );

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(JSON.stringify(await response.json())).not.toContain("parts");
    expect(await correctionRows(jobId)).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259)
describe("owner corrects with a reason on a real database", () => {
  type Line = { kind: string; jobId: string | null; reason: string | null };
  const linesOf = async (s: Shop, reader: Person) => {
    const response = await get(
      reader.app,
      reader.bearer,
      `/v1/ledger-entries?businessId=${s.businessId}&techId=${s.ann.userId}`,
    );
    expect(response.status, await response.clone().text()).toBe(200);
    return ((await response.json()) as { items: Line[] }).items;
  };

  it("Given the owner and a done job, when they send `correctJobAmount` with an amount and a reason, then 200 and the tech's new line in `listLedgerEntries` has that reason", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);

    const response = await correct(s, s.owner, jobId, 30_000);

    expect(response.status, await response.clone().text()).toBe(200);
    // The job line is in the closed week, so only the new correction line is listed.
    const lines = (await linesOf(s, s.owner)).filter((line) => line.jobId === jobId);
    expect(lines.map((line) => [line.kind, line.reason])).toEqual([["correction", REASON]]);
  });

  it("Given a reason with spaces around it, when saved, then the line keeps it without them", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);

    const response = await correct(s, s.owner, jobId, 30_000, randomUUID(), `  ${REASON}   `);

    expect(response.status, await response.clone().text()).toBe(200);
    const [row] = await db.admin`
      select reason from ledger.entries where job_id = ${jobId} and kind = 'correction'`;
    expect(row?.reason).toBe(REASON);
  });

  it("Given no reason, a blank reason or 301 characters, when sent, then 400 `validation_failed` and nothing is saved", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const path = `/v1/jobs/${jobId}/correct-amount`;

    const answers = [
      await post(
        s.owner.app,
        s.owner.bearer,
        path,
        { businessId: s.businessId, amountCents: 30_000 },
        randomUUID(),
      ),
      await correct(s, s.owner, jobId, 30_000, randomUUID(), "   "),
      await correct(s, s.owner, jobId, 30_000, randomUUID(), "a".repeat(301)),
    ];

    expect(answers.map((answer) => answer.status)).toEqual([400, 400, 400]);
    expect(await Promise.all(answers.map(codeOf))).toEqual([
      "validation_failed",
      "validation_failed",
      "validation_failed",
    ]);
    expect(await correctionRows(jobId)).toBe(0);
  });

  it("Given a save, when the same `Idempotency-Key` comes again with the same body, then the same answer and one entry; with another reason, 409 `idempotency_key_reused`", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const key = randomUUID();
    const first = await correct(s, s.owner, jobId, 30_000, key);

    const again = await correct(s, s.owner, jobId, 30_000, key);
    const otherReason = await correct(s, s.owner, jobId, 30_000, key, "Typo in the amount");

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect(await correctionRows(jobId)).toBe(1);
    expect(otherReason.status).toBe(409);
    expect(await codeOf(otherReason)).toBe("idempotency_key_reused");
  });

  it("Given a tech, when they read their own lines, then they see the reason; a tech without `balance.view_all` asking for another tech's lines gets 404", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    await correct(s, s.owner, jobId, 30_000);

    const own = await linesOf(s, s.ann);
    const other = await get(
      s.ann.app,
      s.ann.bearer,
      `/v1/ledger-entries?businessId=${s.businessId}&techId=${s.owner.userId}`,
    );

    expect(own.find((line) => line.kind === "correction")?.reason).toBe(REASON);
    expect(other.status).toBe(404);
  });

  it("Given a tech, when they send `correctJobAmount` with a reason, then 403; the owner of business A on a job of business B gets 404", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    const other = await business("Other Locks");

    const tech = await correct(s, s.ann, jobId, 30_000);
    const outside = await post(
      other.owner.app,
      other.owner.bearer,
      `/v1/jobs/${jobId}/correct-amount`,
      { businessId: other.businessId, amountCents: 30_000, reason: REASON },
      randomUUID(),
    );

    expect(tech.status).toBe(403);
    expect(outside.status).toBe(404);
    expect(await correctionRows(jobId)).toBe(0);
  });

  it("Given a settlement that holds a correction line, when it is read, then that entry answers its reason", async () => {
    const s = await shop();
    const { jobId } = await settledJob(s, 20_000);
    await correct(s, s.owner, jobId, 30_000);
    const week = await post(
      s.owner.app,
      s.owner.bearer,
      "/v1/settlements",
      { businessId: s.businessId, techId: s.ann.userId },
      randomUUID(),
    );
    expect(week.status, await week.clone().text()).toBe(201);
    const { settlement } = (await week.json()) as { settlement: { id: string } };

    const response = await get(
      s.owner.app,
      s.owner.bearer,
      `/v1/settlements/${settlement.id}?businessId=${s.businessId}`,
    );

    expect(response.status, await response.clone().text()).toBe(200);
    const { entries } = (await response.json()) as { entries: Line[] };
    expect(entries.map((entry) => [entry.kind, entry.reason])).toEqual([["correction", REASON]]);
  });
});
