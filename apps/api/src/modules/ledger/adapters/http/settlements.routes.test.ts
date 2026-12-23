// Spec: agent-os/specs/2026-12-14-0700-settlement
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";
const UNKNOWN = "0193b6a0-7c00-7000-8000-0000000000d9";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["settlement.manage", "balance.view_all", "balance.view_own"] },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.close", "balance.view_own"] } },
};

/** Ann's two settlements, newest first, with Postgres microsecond times. */
const annSettlements = [2, 1].map((n) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  tech_id: ANN,
  amount_cents: -1000 * n,
  entry_count: n,
  closed_at: `2026-12-1${n}T05:00:00.123456+00:00`,
  closed_by: OLIVE,
}));

const entry = {
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  tech_id: ANN,
  job_id: "0193b6a0-7c00-7000-8000-0000000000c1",
  kind: "job",
  cents: -1000,
  created_by: ANN,
  created_at: "2026-12-11T04:00:00.5+00:00",
  reason: null,
};

/** The owner's correction of that job, settled with it (B259). */
const correctionEntry = {
  ...entry,
  id: "0193b6a0-7c00-7000-8000-0000000000e2",
  kind: "correction",
  cents: -500,
  created_by: OLIVE,
  created_at: "2026-12-11T05:00:00.5+00:00",
  reason: "Customer paid for a second lock",
};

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

/** Ann's live balance: what her newest settlement took. */
const ANN_BALANCE = -2000;

/** Answers like ledger.close_settlement, settlements_page and settlement_view. */
function answerFor(text: string, params: readonly unknown[]) {
  if (text.includes("close_settlement")) {
    if (params[1] === DAN) return { outcome: "nothing_to_settle" };
    const seen = params[2] ?? null;
    if (seen !== null && seen !== ANN_BALANCE) return { outcome: "balance_changed" };
    return { outcome: "closed", settlement: annSettlements[0] };
  }
  if (text.includes("settlements_page")) {
    const [, tech, beforeAt, , rows] = params;
    if (tech !== ANN) return { outcome: "not_found" };
    const after = annSettlements.filter((s) => beforeAt === null || s.closed_at < String(beforeAt));
    return { outcome: "ok", settlements: after.slice(0, Number(rows)) };
  }
  if (text.includes("settlement_view")) {
    if (params[1] === UNKNOWN) return { outcome: "not_found" };
    return { outcome: "ok", settlement: annSettlements[1], entries: [entry, correctionEntry] };
  }
  return undefined;
}

function setup() {
  const keys = fakeKeys();
  let closes = 0;
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_idempotency_key")) return [{ claim: keys.claim(params) }];
    if (text.includes("save_idempotency_answer")) keys.save(params);
    if (text.includes("close_settlement")) closes += 1;
    const answer = answerFor(text, params);
    return answer ? [{ answer }] : [{}];
  });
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
  const post = (body: unknown, { token = "olive", key = KEY as string | null } = {}) =>
    app.request("/v1/settlements", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        ...(key ? { "idempotency-key": key } : {}),
      },
      body: JSON.stringify(body),
    });
  const get = (path: string, token = "ann") =>
    app.request(path, { headers: { authorization: `Bearer ${token}` } });
  return { post, get, db, closes: () => closes };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const close = (techId = ANN, businessId = BUSINESS) => ({ businessId, techId });

describe("POST /v1/settlements", () => {
  it("given the owner, when they post a settlement for a tech, then they get 201 with the amount, entry count and close time", async () => {
    const { post } = setup();
    const response = await post(close());

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      settlement: {
        id: annSettlements[0]?.id,
        businessId: BUSINESS,
        techId: ANN,
        amountCents: -2000,
        entryCount: 2,
        closedAt: "2026-12-12T05:00:00.123Z",
        closedBy: OLIVE,
      },
    });
  });

  it("given no Idempotency-Key, when posted, then the answer is 400; the same key and body again gives the first answer and one settlement", async () => {
    const { post, closes } = setup();
    const missing = await post(close(), { key: null });
    const first = await post(close());
    const again = await post(close());

    expect(missing.status).toBe(400);
    expect((await errorOf(missing)).code).toBe("idempotency_key_required");
    expect(await again.json()).toEqual(await first.json());
    expect(closes()).toBe(1);
  });

  it("given a tech with nothing to settle, when posted, then the answer is 409 nothing_to_settle", async () => {
    const { post } = setup();
    const response = await post(close(DAN));

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("nothing_to_settle");
  });

  it("given a tech, when they post a settlement, then the answer is 403; a business the caller is not in is 404", async () => {
    const { post, db } = setup();
    const tech = await post(close(), { token: "ann" });
    const outside = await post(close(ANN, OTHER_BUSINESS));

    expect(tech.status).toBe(403);
    expect(outside.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount (B441)
describe("POST /v1/settlements with the amount seen", () => {
  const seen = (seenBalanceCents: unknown, businessId = BUSINESS) => ({
    ...close(ANN, businessId),
    seenBalanceCents,
  });
  const settleCalls = (db: ReturnType<typeof setup>["db"]) =>
    db.calls.filter((call) => call.text.includes("close_settlement")).map((call) => call.params);

  it("Given `seenBalanceCents` equal to the balance, when the owner posts a settlement, then they get 201 and that amount reached the database function", async () => {
    const { post, db } = setup();

    const response = await post(seen(ANN_BALANCE));

    expect(response.status).toBe(201);
    expect(settleCalls(db)).toEqual([[BUSINESS, ANN, ANN_BALANCE]]);
  });

  it("Given a balance that changed, when the owner posts the amount they saw, then they get 409 `balance_changed` and the error has no amount", async () => {
    const { post } = setup();

    const response = await post(seen(-1500));

    expect(response.status).toBe(409);
    const error = await errorOf(response);
    expect(error.code).toBe("balance_changed");
    expect(error.message).not.toMatch(/\d/);
    expect(Object.keys(error).sort()).toEqual(["code", "message", "requestId"]);
  });

  it("Given no `seenBalanceCents` (an older phone build), when posted, then they get 201 as before", async () => {
    const { post, db } = setup();

    const response = await post(close());

    expect(response.status).toBe(201);
    expect(settleCalls(db).map((params) => params[2] ?? null)).toEqual([null]);
  });

  it("Given `seenBalanceCents` that is not a whole number, when posted, then they get 400 `validation_failed` and nothing is settled", async () => {
    const { post, closes } = setup();

    const half = await post(seen(-2000.5));
    const text = await post(seen("-2000"));

    expect([half.status, text.status]).toEqual([400, 400]);
    expect((await errorOf(half)).code).toBe("validation_failed");
    expect((await errorOf(text)).code).toBe("validation_failed");
    expect(closes()).toBe(0);
  });

  it("Given a tech, when they post a settlement with an amount, right or wrong, then they get 403 and never `balance_changed`", async () => {
    const { post, closes } = setup();

    const right = await post(seen(ANN_BALANCE), { token: "ann" });
    const wrong = await post(seen(-1500), { token: "ann" });

    expect([right.status, wrong.status]).toEqual([403, 403]);
    expect((await errorOf(right)).code).toBe("permission_denied");
    expect((await errorOf(wrong)).code).toBe("permission_denied");
    expect(closes()).toBe(0);
  });

  it("Given business A's owner, when they post a settlement with an amount in business B, then they get 404", async () => {
    const { post, closes } = setup();

    const response = await post(seen(ANN_BALANCE, OTHER_BUSINESS));

    expect(response.status).toBe(404);
    expect(closes()).toBe(0);
  });
});

describe("GET /v1/settlements", () => {
  it("given a tech, when they list their settlements, then they get 200 with a page and a cursor that gives the next page", async () => {
    const { get } = setup();
    const first = await get(`/v1/settlements?businessId=${BUSINESS}&techId=${ANN}&limit=1`);
    const page = (await first.json()) as { items: { id: string }[]; nextCursor: string };
    const second = await get(
      `/v1/settlements?businessId=${BUSINESS}&techId=${ANN}&limit=1&cursor=${page.nextCursor}`,
    );

    expect(first.status).toBe(200);
    expect(page.items.map((s) => s.id)).toEqual([annSettlements[0]?.id]);
    expect(await second.json()).toEqual({
      items: [expect.objectContaining({ id: annSettlements[1]?.id, amountCents: -1000 })],
      nextCursor: null,
    });
  });

  it("given a tech, when they list another tech's settlements, then the answer is 404; a broken cursor is 400", async () => {
    const { get } = setup();
    const dans = await get(`/v1/settlements?businessId=${BUSINESS}&techId=${DAN}`);
    const broken = await get(`/v1/settlements?businessId=${BUSINESS}&techId=${ANN}&cursor=x`);

    expect(dans.status).toBe(404);
    expect(broken.status).toBe(400);
  });
});

describe("GET /v1/settlements/{settlementId}", () => {
  it("given a settlement, when it is opened, then the answer is 200 with its entries", async () => {
    const { get } = setup();
    const response = await get(`/v1/settlements/${annSettlements[1]?.id}?businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      settlement: expect.objectContaining({ id: annSettlements[1]?.id, entryCount: 1 }),
      entries: [
        expect.objectContaining({ id: entry.id, cents: -1000 }),
        expect.objectContaining({ id: correctionEntry.id, cents: -500 }),
      ],
    });
  });

  it("given an unknown settlement or one the caller may not see, when opened, then the answer is 404", async () => {
    const { get } = setup();
    const unknown = await get(`/v1/settlements/${UNKNOWN}?businessId=${BUSINESS}`);
    const outside = await get(`/v1/settlements/${UNKNOWN}?businessId=${OTHER_BUSINESS}`);

    expect([unknown.status, outside.status]).toEqual([404, 404]);
  });
});

// Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259)
describe("GET /v1/settlements/{settlementId} reasons", () => {
  it("Given a settlement that holds a correction line, when it is read, then that entry answers its reason", async () => {
    const { get } = setup();

    const response = await get(`/v1/settlements/${annSettlements[1]?.id}?businessId=${BUSINESS}`);

    expect(response.status).toBe(200);
    const opened = (await response.json()) as { entries: { kind: string; reason: unknown }[] };
    expect(opened.entries.map((e) => [e.kind, e.reason])).toEqual([
      ["job", null],
      ["correction", "Customer paid for a second lock"],
    ]);
  });
});
