// Spec: agent-os/specs/2026-12-15-1025-ask-amount-fix (B69: a tech asks for a fix of a done job)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, type Db } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";
const OTHER_KEY = "0193b6a0-7c00-7000-8000-0000000000f8";

/** Ann's done job #1042: $210 at 35%, her line +7350. */
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
/** Ann's done job with no ask yet, for the asks that should be written. */
const FRESH_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
/** Ann's arrived job: not done. */
const ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
/** Dan's done job in the same business. */
const DANS_JOB = "0193b6a0-7c00-7000-8000-0000000000d1";
/** Bob's done job in the other business. */
const BOBS_JOB = "0193b6a0-7c00-7000-8000-0000000000b1";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: {
      [BUSINESS]: ["balance.view_own", "balance.view_all", "job.change_amount_after_close"],
    },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.close", "balance.view_own"] } },
  dan: { userId: DAN, businesses: { [BUSINESS]: ["job.close", "balance.view_own"] } },
  helper: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  // Owns the other business only.
  bob: {
    userId: BOB,
    businesses: { [OTHER_BUSINESS]: ["balance.view_own", "balance.view_all"] },
  },
};

interface FakeJob {
  business: string;
  tech: string;
  status: string;
  number: number;
}

const jobs: Record<string, FakeJob> = {
  [JOB]: { business: BUSINESS, tech: ANN, status: "done", number: 1042 },
  [FRESH_JOB]: { business: BUSINESS, tech: ANN, status: "done", number: 1043 },
  [ARRIVED_JOB]: { business: BUSINESS, tech: ANN, status: "arrived", number: 1044 },
  [DANS_JOB]: { business: BUSINESS, tech: DAN, status: "done", number: 1045 },
  [BOBS_JOB]: { business: OTHER_BUSINESS, tech: BOB, status: "done", number: 7 },
};

const names: Record<string, string> = { [ANN]: "Ann", [DAN]: "Dan", [BOB]: "Bob" };

/** A fix request row as the database answers it, with Postgres microsecond times. */
interface AskRow {
  id: string;
  business_id: string;
  job_id: string;
  job_number: number;
  job_type_name: string;
  tech_id: string;
  tech_name: string | null;
  reason: string;
  note: string | null;
  created_at: string;
  answered_at: string | null;
}

const askRow = (n: number, job: string, change: Partial<AskRow> = {}): AskRow => {
  const found = jobs[job] as FakeJob;
  return {
    id: `0193b6a0-7c00-7000-8000-0000000001${String(n).padStart(2, "0")}`,
    business_id: found.business,
    job_id: job,
    job_number: found.number,
    job_type_name: "Car lockout",
    tech_id: found.tech,
    tech_name: names[found.tech] ?? null,
    reason: "wrong_price",
    note: null,
    created_at: `2026-12-15T10:00:${String(n).padStart(2, "0")}.123456+00:00`,
    answered_at: null,
    ...change,
  };
};

/** Keys like platform.idempotency_keys: a claim, then its saved answer. */
function fakeKeys() {
  const keys = new Map<string, { hash: string; answer?: unknown }>();
  let pending: { key: string; hash: string } | undefined;
  return {
    claim(params: readonly unknown[]) {
      const [, key, hash] = params.map(String);
      const saved = keys.get(String(key));
      if (!saved) {
        pending = { key: String(key), hash: String(hash) };
        return { outcome: "new" };
      }
      if (saved.hash !== hash) return { outcome: "reused" };
      return { outcome: "repeat", answer: saved.answer };
    },
    save(params: readonly unknown[]) {
      if (pending) keys.set(pending.key, { ...pending, answer: JSON.parse(String(params[2])) });
    },
  };
}

/**
 * Answers like ledger.job_line, ledger.ask_fix and ledger.fix_requests_page for the caller:
 * only the job's own tech finds it, only a done job has a line, one open ask per tech and job.
 */
function fakeLedger(asks: AskRow[]) {
  const ownJob = (user: string, business: unknown, job: unknown) => {
    const found = jobs[String(job)];
    if (!found || found.business !== business || found.tech !== user) return null;
    return found;
  };
  const openAsk = (user: string, job: unknown) =>
    asks.find((a) => a.job_id === job && a.tech_id === user && a.answered_at === null) ?? null;
  return {
    jobLine(user: string, params: readonly unknown[]) {
      const [business, job] = params;
      const found = ownJob(user, business, job);
      if (!found) return { outcome: "not_found" };
      if (found.status !== "done") return { outcome: "illegal" };
      return {
        outcome: "ok",
        line: {
          job_id: job,
          business_name: "Key Pro",
          job_number: found.number,
          job_type_name: "Car lockout",
          amount_cents: 21000,
          tech_percent: 35,
          line_cents: 7350,
          owner_name: "Olive",
          open_fix_request: openAsk(user, job),
        },
      };
    },
    askFix(user: string, params: readonly unknown[]) {
      const [business, job, reason, note] = params;
      const found = ownJob(user, business, job);
      if (!found) return { outcome: "not_found" };
      if (found.status !== "done") return { outcome: "illegal" };
      if (openAsk(user, job)) return { outcome: "fix_already_asked" };
      const row = askRow(50 + asks.length, String(job), {
        reason: String(reason),
        note: note === null ? null : String(note),
      });
      asks.push(row);
      return { outcome: "asked", fix_request: row };
    },
    page(user: string, params: readonly unknown[]) {
      const [business, state, beforeAt, , rows] = params;
      const seesAll = user === OLIVE || user === BOB;
      const listed = asks
        .filter((a) => a.business_id === business)
        .filter((a) => seesAll || a.tech_id === user)
        .filter((a) => state === "all" || a.answered_at === null)
        .filter((a) => beforeAt === null || a.created_at < String(beforeAt))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { outcome: "ok", fix_requests: listed.slice(0, Number(rows)) };
    },
  };
}

function setup(asks: AskRow[] = []) {
  const keys = fakeKeys();
  const ledger = fakeLedger(asks);
  // The fake answers by caller, so it learns who is asking from asCaller.
  let user = "";
  const fake = createFakeDb((text, params) => {
    if (text.includes("claim_idempotency_key")) return [{ claim: keys.claim(params) }];
    if (text.includes("save_idempotency_answer")) keys.save(params);
    if (text.includes("ledger.job_line")) return [{ answer: ledger.jobLine(user, params) }];
    if (text.includes("ledger.ask_fix")) return [{ answer: ledger.askFix(user, params) }];
    if (text.includes("ledger.fix_requests_page")) return [{ answer: ledger.page(user, params) }];
    return [{}];
  });
  const db: Db & { calls: typeof fake.calls } = {
    ...fake,
    asCaller: (userId, work) => {
      user = userId;
      return fake.asCaller(userId, work);
    },
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const get = (path: string, token = "ann") =>
    app.request(path, { headers: { authorization: `Bearer ${token}` } });
  const ask = (job: string, body: unknown, { token = "ann", key = KEY } = {}) =>
    app.request(`/v1/jobs/${job}/fix-requests`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        "idempotency-key": key,
      },
      body: JSON.stringify(body),
    });
  const correct = (job: string, token: string) =>
    app.request(`/v1/jobs/${job}/correct-amount`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        "idempotency-key": OTHER_KEY,
      },
      body: JSON.stringify({ businessId: BUSINESS, amountCents: 30000, reason: "Price fixed" }),
    });
  const askCalls = () => db.calls.filter((call) => call.text.includes("ledger.ask_fix"));
  return { get, ask, correct, db, asks, askCalls };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const lineOf = (job: string, businessId = BUSINESS) =>
  `/v1/jobs/${job}/line?businessId=${businessId}`;
const askBody = (change: Record<string, unknown> = {}) => ({
  businessId: BUSINESS,
  reason: "parts_missing",
  note: "The $40 cylinder is not on it",
  ...change,
});
const itemsOf = async (response: Response) =>
  ((await response.json()) as { items: { id: string }[] }).items.map((item) => item.id);

describe("GET /v1/jobs/{jobId}/line", () => {
  it("Given a tech's done job, when they call `getJobLine`, then 200 with the line, `openFixRequest` null", async () => {
    const { get } = setup();

    const response = await get(lineOf(JOB));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      line: {
        jobId: JOB,
        businessName: "Key Pro",
        jobNumber: 1042,
        jobTypeName: "Car lockout",
        amountCents: 21000,
        techPercent: 35,
        lineCents: 7350,
        ownerName: "Olive",
        openFixRequest: null,
      },
    });
  });

  it("Given a job not done, when its tech calls `getJobLine`, then 409 `illegal_status_change`", async () => {
    const { get } = setup();

    const response = await get(lineOf(ARRIVED_JOB));

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });
});

describe("POST /v1/jobs/{jobId}/fix-requests", () => {
  it("Given a tech's done job, when they call `createFixRequest` with `parts_missing` and a note, then 201 with the ask, `answeredAt` null", async () => {
    const { ask, asks } = setup();

    const response = await ask(FRESH_JOB, askBody());

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      fixRequest: {
        id: asks[0]?.id,
        businessId: BUSINESS,
        jobId: FRESH_JOB,
        jobNumber: 1043,
        jobTypeName: "Car lockout",
        techId: ANN,
        techName: "Ann",
        reason: "parts_missing",
        note: "The $40 cylinder is not on it",
        createdAt: "2026-12-15T10:00:50.123Z",
        answeredAt: null,
      },
    });
  });

  it("Given a note of only spaces, when the tech asks, then the ask is saved with note null", async () => {
    const { ask, askCalls } = setup();

    const response = await ask(FRESH_JOB, askBody({ note: "    " }));

    expect(response.status).toBe(201);
    expect(((await response.json()) as { fixRequest: { note: unknown } }).fixRequest.note).toBe(
      null,
    );
    expect(askCalls().map((call) => call.params[3])).toEqual([null]);
  });

  it.each([
    ["reason", { reason: undefined }],
    ["reason", { reason: "too_slow" }],
    ["note", { note: "x".repeat(501) }],
  ])(
    "Given a missing or unknown reason, or a note over 500 characters, when the tech asks, then 400 `validation_failed` (%s)",
    async (path, change) => {
      const { ask, askCalls } = setup();

      const response = await ask(FRESH_JOB, askBody(change));

      expect(response.status).toBe(400);
      const error = await errorOf(response);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((d) => d.path)).toContain(path);
      expect(askCalls()).toHaveLength(0);
    },
  );

  it("Given the same `Idempotency-Key` sent twice, when the tech asks, then one ask exists and both answers are the same", async () => {
    const { ask, asks, askCalls } = setup();

    const first = await ask(FRESH_JOB, askBody());
    const again = await ask(FRESH_JOB, askBody());

    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(await again.json()).toEqual(await first.json());
    expect(asks).toHaveLength(1);
    expect(askCalls()).toHaveLength(1);
  });

  it("Given an open ask on the job, when the tech asks again with a new key, then 409 `fix_already_asked`", async () => {
    const { ask, asks } = setup([askRow(1, JOB)]);

    const response = await ask(JOB, askBody(), { key: OTHER_KEY });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("fix_already_asked");
    expect(asks).toHaveLength(1);
  });

  it("Given a job not done, when its tech asks, then 409 `illegal_status_change`", async () => {
    const { ask, asks } = setup();

    const response = await ask(ARRIVED_JOB, askBody());

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
    expect(asks).toHaveLength(0);
  });
});

describe("GET /v1/fix-requests", () => {
  /** Ann's answered ask (oldest), Ann's open ask, Dan's open ask (newest). */
  const seeded = () => [
    askRow(1, FRESH_JOB, { answered_at: "2026-12-15T11:00:00.5+00:00" }),
    askRow(2, JOB, { note: "Was $250" }),
    askRow(3, DANS_JOB, { reason: "not_my_job" }),
  ];

  it("Given open and answered asks, when the owner calls `listFixRequests`, then 200 with every tech's open asks newest first; with `state=all` the answered ones too", async () => {
    const asks = seeded();
    const { get } = setup(asks);

    const open = await get(`/v1/fix-requests?businessId=${BUSINESS}`, "olive");
    const all = await get(`/v1/fix-requests?businessId=${BUSINESS}&state=all`, "olive");

    expect(open.status).toBe(200);
    const openPage = (await open.json()) as { items: Record<string, unknown>[] };
    expect(openPage.items.map((item) => item.id)).toEqual([asks[2]?.id, asks[1]?.id]);
    expect(openPage.items[1]).toMatchObject({
      techId: ANN,
      techName: "Ann",
      jobNumber: 1042,
      note: "Was $250",
      answeredAt: null,
    });
    expect(all.status).toBe(200);
    const allPage = (await all.json()) as { items: Record<string, unknown>[] };
    expect(allPage.items.map((item) => item.id)).toEqual([asks[2]?.id, asks[1]?.id, asks[0]?.id]);
    expect(allPage.items[2]?.answeredAt).toBe("2026-12-15T11:00:00.500Z");
  });

  it("Given a tech, when they call `listFixRequests`, then only their own asks come back", async () => {
    const asks = seeded();
    const { get, db } = setup(asks);

    const response = await get(`/v1/fix-requests?businessId=${BUSINESS}&state=all`);

    expect(response.status).toBe(200);
    expect(await itemsOf(response)).toEqual([asks[1]?.id, asks[0]?.id]);
    expect(db.calls.map((call) => [call.userId, call.params[0], call.params[1]])).toEqual([
      [ANN, BUSINESS, "all"],
    ]);
  });
});

describe("fix request permissions", () => {
  it("Given a tech, when they call `getJobLine` or `createFixRequest` for another tech's job in the same business, then 404 and nothing is written", async () => {
    const { get, ask, asks, db } = setup();

    const line = await get(lineOf(DANS_JOB));
    const asked = await ask(DANS_JOB, askBody());

    expect([line.status, asked.status]).toEqual([404, 404]);
    expect((await errorOf(line)).code).toBe("not_found");
    expect((await errorOf(asked)).code).toBe("not_found");
    expect(asks).toHaveLength(0);
    // The database decides whose job it is, so the route must have asked it.
    expect(
      db.calls.filter((call) => !call.text.includes("idempotency")).map((call) => call.params[1]),
    ).toEqual([DANS_JOB, DANS_JOB]);
  });

  it("Given a person of business A, when they call any of the three routes for business B (or a job of B), then 404 and nothing is written", async () => {
    const { get, ask, asks, db } = setup();

    const responses = [
      await get(lineOf(JOB, OTHER_BUSINESS)),
      await ask(JOB, askBody({ businessId: OTHER_BUSINESS })),
      await get(`/v1/fix-requests?businessId=${OTHER_BUSINESS}`),
      await get(lineOf(BOBS_JOB)),
      await ask(BOBS_JOB, askBody(), { key: OTHER_KEY }),
    ];

    expect(responses.map((r) => r.status)).toEqual([404, 404, 404, 404, 404]);
    const codes = await Promise.all(responses.map(async (r) => (await errorOf(r)).code));
    expect(new Set(codes)).toEqual(new Set(["not_found"]));
    expect(asks).toHaveLength(0);
    // Not in B: refused before the database. A job of B asked inside A: the database finds none.
    expect(
      db.calls
        .filter((call) => !call.text.includes("idempotency"))
        .map((call) => [call.params[0], call.params[1]]),
    ).toEqual([
      [BUSINESS, BOBS_JOB],
      [BUSINESS, BOBS_JOB],
    ]);
  });

  it("Given a tech, when they ask for a fix, then the job's amount, shares and ledger stay as they were (the tech still cannot change the amount: `correctJobAmount` answers 403 for them)", async () => {
    const { ask, correct, db } = setup();

    const asked = await ask(FRESH_JOB, askBody());
    const corrected = await correct(FRESH_JOB, "ann");

    expect(asked.status).toBe(201);
    // The ask touches only the key, ledger.ask_fix and the outbox delivery of its notices
    // (B197): no correction, close or entry write.
    expect(
      db.calls
        .map((call) => call.text)
        .filter(
          (text) =>
            !text.includes("claim_idempotency_key") &&
            !text.includes("save_idempotency_answer") &&
            !text.includes("ledger.ask_fix") &&
            !text.includes("platform.claim_events"),
        ),
    ).toEqual([]);
    expect(corrected.status).toBe(403);
    expect((await errorOf(corrected)).code).toBe("permission_denied");
  });

  it("Given a caller without `balance.view_own`, when they call any of the three routes, then 403", async () => {
    const { get, ask, db } = setup();

    const responses = [
      await get(lineOf(JOB), "helper"),
      await ask(FRESH_JOB, askBody(), { token: "helper" }),
      await get(`/v1/fix-requests?businessId=${BUSINESS}`, "helper"),
    ];

    expect(responses.map((r) => r.status)).toEqual([403, 403, 403]);
    const codes = await Promise.all(responses.map(async (r) => (await errorOf(r)).code));
    expect(new Set(codes)).toEqual(new Set(["permission_denied"]));
    expect(db.calls).toHaveLength(0);
  });
});
