// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
/** The saved tax of a job closed without one, in a business that keeps it (B718). */
const NO_TAX = { tax_basis_points: null, tech_shares_tax: false };
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
/** A done job with $40 of parts the tech paid (B78). */
const PARTS_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.change_amount_after_close"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.close", "balance.view_own"] } },
};

const savedJob = {
  id: JOB,
  business_id: BUSINESS,
  number: 1042,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "done",
  tech_id: ANN,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-14T03:00:00+00:00",
  stuck: false,
  duration_minutes: 60,
};

/** A $100 card job of Ann's at 30%: its move so far is +3000. */
const MOVE_SO_FAR = 3000;

function correctedAnswer(params: readonly unknown[]) {
  const money = JSON.parse(String(params[2]));
  return {
    outcome: "corrected",
    job: savedJob,
    close: {
      result: "done",
      closed_at: "2026-12-14T04:00:00+00:00",
      closed_by: ANN,
      cancel_reason: null,
      money: {
        amount_cents: money.amount_cents,
        parts: [],
        parts_cents: 0,
        payment_method: "card",
        paid_to: "business",
        tech_percent: 30,
        tech_share_cents: money.tech_share_cents,
        tax_basis_points: null,
        tax_cents: 0,
        tech_shares_tax: false,
        business_share_cents: money.business_share_cents,
        balance_change_cents: money.balance_change_cents,
      },
    },
    correction_cents: money.balance_change_cents - MOVE_SO_FAR,
  };
}

/** Keys like platform.idempotency_keys: a claim, then its saved answer. */
function fakeKeys() {
  const keys = new Map<string, { hash: string; answer?: unknown }>();
  let pending: { key: string; hash: string } | undefined;
  const claim = (params: readonly unknown[]) => {
    const [, key, hash] = params.map(String);
    const saved = keys.get(String(key));
    if (!saved) {
      pending = { key: String(key), hash: String(hash) };
      return { outcome: "new" };
    }
    if (saved.hash !== hash) return { outcome: "reused" };
    return { outcome: "repeat", answer: saved.answer };
  };
  /** The rows of a key function; undefined for any other SQL. */
  return (text: string, params: readonly unknown[]) => {
    if (text.includes("claim_idempotency_key")) return [{ claim: claim(params) }];
    if (!text.includes("save_idempotency_answer")) return undefined;
    if (pending) keys.set(pending.key, { ...pending, answer: JSON.parse(String(params[2])) });
    return [{}];
  };
}

function setup() {
  const keys = fakeKeys();
  let corrections = 0;
  let corrected: object | undefined;
  let lastMoney: Record<string, unknown> | undefined;
  const db = createFakeDb((text, params) => {
    const keyRows = keys(text, params);
    if (keyRows) return keyRows;
    if (text.includes("correct_view")) {
      if (params[1] === ARRIVED_JOB) return [{ answer: { outcome: "illegal" } }];
      if (params[1] === PARTS_JOB) {
        const parts = [{ cost_cents: 4000, paid_by: "tech" }];
        return [
          { answer: { outcome: "ready", tech_percent: 30, paid_to: "business", ...NO_TAX, parts } },
        ];
      }
      return [
        {
          answer: { outcome: "ready", tech_percent: 30, paid_to: "business", ...NO_TAX, parts: [] },
        },
      ];
    }
    if (text.includes("correct_amount")) {
      corrections += 1;
      lastMoney = JSON.parse(String(params[2]));
      corrected = correctedAnswer(params);
      return [{ answer: corrected }];
    }
    // B407: a repeat reads the corrected job again.
    if (text.includes("corrected_job")) return [{ answer: { ...corrected, outcome: "found" } }];
    return [{}];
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
  const post = (job: string, body: unknown, { token = "olive", key = KEY as string | null } = {}) =>
    app.request(`/v1/jobs/${job}/correct-amount`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        ...(key ? { "idempotency-key": key } : {}),
      },
      body: JSON.stringify(body),
    });
  return { post, db, corrections: () => corrections, lastMoney: () => lastMoney };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const REASON = "Customer paid for a second lock";
/** A correction body; a null reason leaves the field out. */
const body = (amountCents = 20000, businessId = BUSINESS, reason: string | null = REASON) => ({
  businessId,
  amountCents,
  ...(reason === null ? {} : { reason }),
});

describe("POST /v1/jobs/{jobId}/correct-amount", () => {
  it("given the owner and a done job, when they post a new amount, then they get 200 with the new amount, shares, close move and the correction cents", async () => {
    const { post } = setup();
    const response = await post(JOB, body());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { id: JOB, status: "done" },
      close: {
        money: {
          amountCents: 20000,
          techShareCents: 6000,
          businessShareCents: 14000,
          balanceChangeCents: 6000,
        },
      },
      correctionCents: 3000,
    });
  });

  it("given no Idempotency-Key, when a correction is posted, then the answer is 400 idempotency_key_required", async () => {
    const { post } = setup();
    const response = await post(JOB, body(), { key: null });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("idempotency_key_required");
  });

  it("given the same key and body again, when posted, then the first answer comes back and one correction is saved; another body is 409 idempotency_key_reused", async () => {
    const { post, corrections } = setup();
    const first = await post(JOB, body());
    const again = await post(JOB, body());
    const other = await post(JOB, body(30000));

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    expect(corrections()).toBe(1);
    expect(other.status).toBe(409);
    expect((await errorOf(other)).code).toBe("idempotency_key_reused");
  });

  it("given a job that is not done, when a correction is posted, then the answer is 409 illegal_status_change", async () => {
    const { post } = setup();
    const response = await post(ARRIVED_JOB, body());

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it.each([10.5, -1, 10_000_001])(
    "given the amount %s, when posted, then the answer is 400 at amountCents",
    async (amountCents) => {
      const { post, corrections } = setup();
      const response = await post(JOB, body(amountCents));

      expect(response.status).toBe(400);
      expect((await errorOf(response)).details?.map((d) => d.path)).toContain("amountCents");
      expect(corrections()).toBe(0);
    },
  );

  it("given a tech, when they post a correction, then the answer is 403; another business's job is 404", async () => {
    const { post, db } = setup();
    const tech = await post(JOB, body(), { token: "ann" });
    const outside = await post(JOB, body(20000, OTHER_BUSINESS));

    expect(tech.status).toBe(403);
    expect(outside.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });

  // Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185)
  it("given an owner and a done job, when they correct its amount, then the answer's job carries its number", async () => {
    const { post } = setup();

    const response = await post(JOB, body());

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { number?: number } };
    expect(answer.job.number).toBe(1042);
  });
});

// Spec: agent-os/specs/2026-12-18-2310-correction-parts-confirm (B78)
describe("POST /v1/jobs/{jobId}/correct-amount below the parts cost", () => {
  const below = (amountCents: number, more: Record<string, unknown> = {}) => ({
    ...body(amountCents),
    ...more,
  });

  it("Given a done job whose parts cost more than the new amount and no confirm, when the owner corrects the amount, then it is refused with 409 `parts_above_amount_not_confirmed` and nothing is written", async () => {
    const { post, corrections } = setup();

    const response = await post(PARTS_JOB, below(3000));

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("parts_above_amount_not_confirmed");
    expect(corrections()).toBe(0);
  });

  it("Given a done job whose parts cost more than the new amount and `confirmPartsAboveAmount: true`, when the owner corrects the amount, then it is saved, the loss is shared by percent and a correction entry is written", async () => {
    const { post, corrections } = setup();

    const response = await post(PARTS_JOB, below(3000, { confirmPartsAboveAmount: true }));

    expect(response.status).toBe(200);
    // 3000 - 4000 = -1000; tech 30% = -300 + 4000 parts back.
    expect(await response.json()).toMatchObject({
      close: { money: { amountCents: 3000, techShareCents: 3700, businessShareCents: -700 } },
    });
    expect(corrections()).toBe(1);
  });

  it("Given parts that cost exactly the new amount, when the owner corrects without a confirm, then it is saved", async () => {
    const { post, corrections } = setup();

    const response = await post(PARTS_JOB, below(4000));

    expect(response.status).toBe(200);
    expect(corrections()).toBe(1);
  });

  it("Given a refused correction for missing confirm, when the same Idempotency-Key is sent again with the confirm, then the job is corrected once (one correction entry)", async () => {
    const { post, corrections } = setup();
    const refused = await post(PARTS_JOB, below(3000));

    const confirmed = await post(PARTS_JOB, below(3000, { confirmPartsAboveAmount: true }));
    const again = await post(PARTS_JOB, below(3000, { confirmPartsAboveAmount: true }));

    expect(refused.status).toBe(409);
    expect(confirmed.status).toBe(200);
    expect(again.status).toBe(200);
    expect(corrections()).toBe(1);
  });

  it('Given a refusal, when its message is read, then it has the close\'s words: "The parts cost more than the job. Ask the person to confirm, then send again"', async () => {
    const { post } = setup();

    const response = await post(PARTS_JOB, below(3000));

    expect((await errorOf(response)).message).toBe(
      "The parts cost more than the job. Ask the person to confirm, then send again",
    );
  });

  it("Given a job that is not done, when the owner corrects below the parts without a confirm, then it is 409 `illegal_status_change` (status first)", async () => {
    const { post, corrections } = setup();

    const response = await post(ARRIVED_JOB, below(0));

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
    expect(corrections()).toBe(0);
  });

  it("Given a tech (no `job.change_amount_after_close`), when they send a correction with the confirm, then it is 403 `permission_denied`", async () => {
    const { post, db } = setup();

    const response = await post(PARTS_JOB, below(3000, { confirmPartsAboveAmount: true }), {
      token: "ann",
    });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259)
describe("POST /v1/jobs/{jobId}/correct-amount with a reason", () => {
  it("Given the owner and a done job, when they send `correctJobAmount` with an amount and a reason, then 200 and the reason goes to the database with the money", async () => {
    const { post, lastMoney } = setup();

    const response = await post(JOB, body(20000, BUSINESS, REASON));

    expect(response.status).toBe(200);
    expect(lastMoney()?.reason).toBe(REASON);
  });

  it("Given a reason with spaces around it, when saved, then the line keeps it without them", async () => {
    const { post, lastMoney } = setup();

    const response = await post(JOB, body(20000, BUSINESS, `   ${REASON}  `));

    expect(response.status).toBe(200);
    expect(lastMoney()?.reason).toBe(REASON);
  });

  it.each([
    ["no reason", null],
    ["a blank reason", "   "],
    ["301 characters", "a".repeat(301)],
  ])(
    "Given %s, when sent, then 400 `validation_failed` and nothing is saved",
    async (_case, reason) => {
      const { post, corrections } = setup();

      const response = await post(JOB, body(20000, BUSINESS, reason));

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(corrections()).toBe(0);
    },
  );

  it("Given a save, when the same `Idempotency-Key` comes again with the same body, then the same answer and one entry; with another reason, 409 `idempotency_key_reused`", async () => {
    const { post, corrections } = setup();
    const first = await post(JOB, body());

    const again = await post(JOB, body());
    const otherReason = await post(JOB, body(20000, BUSINESS, "Typo in the amount"));

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    expect(corrections()).toBe(1);
    expect(otherReason.status).toBe(409);
    expect((await errorOf(otherReason)).code).toBe("idempotency_key_reused");
  });

  it("Given a tech, when they send `correctJobAmount` with a reason, then 403; the owner of business A on a job of business B gets 404", async () => {
    const { post, db } = setup();

    const tech = await post(JOB, body(), { token: "ann" });
    const outside = await post(JOB, body(20000, OTHER_BUSINESS));

    expect(tech.status).toBe(403);
    expect(outside.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-19-0130-job-tech-share-change (B260)
// Own fixtures (35%, $40 parts the tech paid), scoped so they stay apart from the ones above.
describe("correct-amount and its preview with techPercent (B260)", () => {
  const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
  const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
  const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
  const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
  const ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
  const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";
  const REASON = "Share agreed with Dani";

  const callers: Record<string, Caller> = {
    olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.change_amount_after_close"] } },
    dani: { userId: DANI, businesses: { [BUSINESS]: ["job.close", "balance.view_own"] } },
  };

  /** $200 cash to Dani, $40 parts Dani paid, 35%: Dani 9600, the business 10400, move -10400. */
  const SAVED = {
    amount_cents: 20000,
    tech_share_cents: 9600,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: 10400,
    tech_percent: 35,
    paid_to: "tech",
    parts: [{ cost_cents: 4000, paid_by: "tech" }],
  };
  const MOVE_SO_FAR = -10400;

  const savedJob = {
    id: JOB,
    business_id: BUSINESS,
    number: 1042,
    customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
    job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
    status: "done",
    tech_id: DANI,
    address: "1 Main St",
    scheduled_at: null,
    urgent: false,
    quoted_price_cents: null,
    tax_basis_points: null,
    lead_source: null,
    notes: null,
    custom_fields: {},
    created_at: "2026-12-14T03:00:00+00:00",
    stuck: false,
    duration_minutes: 60,
  };

  /** Like jobs.correct_amount: keeps the percent it is sent, or the saved one. */
  function correctedAnswer(money: Record<string, number | string | null | undefined>) {
    return {
      outcome: "corrected",
      job: savedJob,
      close: {
        result: "done",
        closed_at: "2026-12-14T04:00:00+00:00",
        closed_by: DANI,
        cancel_reason: null,
        money: {
          amount_cents: money.amount_cents,
          parts: [{ name: "Lock", quantity: 1, cost_cents: 4000, paid_by: "tech" }],
          parts_cents: 4000,
          payment_method: "cash",
          paid_to: "tech",
          tech_percent: money.tech_percent ?? SAVED.tech_percent,
          tech_share_cents: money.tech_share_cents,
          tax_basis_points: null,
          tax_cents: 0,
          tech_shares_tax: false,
          business_share_cents: money.business_share_cents,
          balance_change_cents: money.balance_change_cents,
        },
      },
      correction_cents: Number(money.balance_change_cents) - MOVE_SO_FAR,
    };
  }

  const { tech_percent, paid_to, parts } = SAVED;
  const VIEW = { tech_percent, paid_to, ...NO_TAX, parts };
  /** What jobs.correction_peek and jobs.correct_view answer: the job not done is illegal. */
  const readOf = (job: unknown, ready: object) =>
    job === ARRIVED_JOB ? { outcome: "illegal" } : { outcome: "ready", ...ready };

  function setup() {
    const keys = fakeKeys();
    const writes: Record<string, number | string | null | undefined>[] = [];
    let corrected: object | undefined;
    const db = createFakeDb((text, params) => {
      const keyRows = keys(text, params);
      if (keyRows) return keyRows;
      if (text.includes("correction_peek")) return [{ answer: readOf(params[1], SAVED) }];
      if (text.includes("correct_view")) return [{ answer: readOf(params[1], VIEW) }];
      if (text.includes("correct_amount")) {
        const money = JSON.parse(String(params[2]));
        writes.push(money);
        corrected = correctedAnswer(money);
        return [{ answer: corrected }];
      }
      if (text.includes("corrected_job")) return [{ answer: { ...corrected, outcome: "found" } }];
      return [{}];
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
    const post = (job: string, body: Record<string, unknown>, token = "olive") =>
      app.request(`/v1/jobs/${job}/correct-amount`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "idempotency-key": KEY,
        },
        body: JSON.stringify({ businessId: BUSINESS, amountCents: 20000, reason: REASON, ...body }),
      });
    const preview = (job: string, query: string) =>
      app.request(`/v1/jobs/${job}/correction-preview?businessId=${BUSINESS}${query}`, {
        headers: { authorization: "Bearer olive" },
      });
    return { post, preview, db, writes };
  }

  const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

  describe("POST /v1/jobs/{jobId}/correct-amount with techPercent", () => {
    it("Given the owner and a done job of $200, parts $40 paid by the tech, at 35% (tech $96), when they send `correctJobAmount` with the same amount, `techPercent` 40 and a reason, then 200, `close.techPercent` 40, the tech share $104 and `correctionCents` the change of the tech's balance for who was paid", async () => {
      const { post, writes } = setup();

      const response = await post(JOB, { techPercent: 40 });

      // 20000 - 4000 = 16000; 40% = 6400 + 4000 parts back = 10400; cash to the tech: -9600.
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        close: {
          money: {
            amountCents: 20000,
            techPercent: 40,
            techShareCents: 10400,
            businessShareCents: 9600,
            balanceChangeCents: -9600,
          },
        },
        correctionCents: 800,
      });
      expect(writes).toEqual([expect.objectContaining({ tech_percent: 40, reason: REASON })]);
    });

    it("Given `techPercent` and a new amount together, when saved, then the split uses both (parts back, then the new percent) and one correction entry is written", async () => {
      const { post, writes } = setup();

      const response = await post(JOB, { amountCents: 30000, techPercent: 40 });

      // 30000 - 4000 = 26000; 40% = 10400 + 4000 parts back = 14400; the business 15600.
      expect(response.status).toBe(200);
      expect(writes).toEqual([
        expect.objectContaining({
          amount_cents: 30000,
          tech_percent: 40,
          tech_share_cents: 14400,
          tax_basis_points: null,
          business_share_cents: 15600,
          balance_change_cents: -15600,
        }),
      ]);
    });

    it("Given no `techPercent`, when saved, then the split uses the saved percent (as before)", async () => {
      const { post, writes } = setup();

      const response = await post(JOB, { amountCents: 30000 });

      // 26000 at 35% = 9100 + 4000 = 13100.
      expect(response.status).toBe(200);
      expect(writes).toHaveLength(1);
      expect(writes[0]).toMatchObject({ tech_share_cents: 13100, business_share_cents: 16900 });
      expect(writes[0]?.tech_percent ?? 35).toBe(35);
    });

    it.each([37.5, -1, 101])(
      "Given `techPercent` %s, when sent, then 400 `validation_failed` and nothing is saved",
      async (techPercent) => {
        const { post, writes } = setup();

        const response = await post(JOB, { techPercent });

        expect(response.status).toBe(400);
        const error = await errorOf(response);
        expect(error.code).toBe("validation_failed");
        expect(error.details?.map((d) => d.path)).toContain("techPercent");
        expect(writes).toEqual([]);
      },
    );

    it("Given the same `Idempotency-Key` with the same body, when sent again, then the same answer and one entry; with another `techPercent`, 409 `idempotency_key_reused`", async () => {
      const { post, writes } = setup();
      const first = await post(JOB, { techPercent: 40 });

      const again = await post(JOB, { techPercent: 40 });
      const other = await post(JOB, { techPercent: 45 });

      expect(again.status).toBe(200);
      expect(await again.json()).toEqual(await first.json());
      expect(writes).toHaveLength(1);
      expect(other.status).toBe(409);
      expect((await errorOf(other)).code).toBe("idempotency_key_reused");
    });

    it("Given parts above the amount, when the percent changes, then the loss is shared by the new percent; the B78 confirm is asked as for an amount fix", async () => {
      const { post, writes } = setup();
      const unconfirmed = await post(JOB, { amountCents: 3000, techPercent: 40 });

      const confirmed = await post(JOB, {
        amountCents: 3000,
        techPercent: 40,
        confirmPartsAboveAmount: true,
      });

      // 3000 - 4000 = -1000; 40% of the loss = -400 + 4000 parts back = 3600; the business -600.
      expect(unconfirmed.status).toBe(409);
      expect((await errorOf(unconfirmed)).code).toBe("parts_above_amount_not_confirmed");
      expect(confirmed.status).toBe(200);
      expect(writes).toEqual([
        expect.objectContaining({
          amount_cents: 3000,
          tech_percent: 40,
          tech_share_cents: 3600,
          tax_basis_points: null,
          business_share_cents: -600,
        }),
      ]);
    });

    it("Given a tech, when they send `correctJobAmount` with `techPercent`, then 403; the owner of business A on a job of business B gets 404", async () => {
      const { post, db } = setup();

      const tech = await post(JOB, { techPercent: 40 }, "dani");
      const outside = await post(JOB, { techPercent: 40, businessId: OTHER_BUSINESS });

      expect(tech.status).toBe(403);
      expect(outside.status).toBe(404);
      expect(db.calls).toHaveLength(0);
    });

    it("Given a job not done, when its percent is corrected or previewed, then 409 `illegal_status_change`", async () => {
      const { post, preview, writes } = setup();

      const corrected = await post(ARRIVED_JOB, { techPercent: 40 });
      const previewed = await preview(ARRIVED_JOB, "&techPercent=40");

      expect(corrected.status).toBe(409);
      expect((await errorOf(corrected)).code).toBe("illegal_status_change");
      expect(previewed.status).toBe(409);
      expect((await errorOf(previewed)).code).toBe("illegal_status_change");
      expect(writes).toEqual([]);
    });
  });

  describe("GET /v1/jobs/{jobId}/correction-preview with techPercent", () => {
    it("Given `previewJobCorrection` with `techPercent` only, when read, then `after` is the saved amount split with that percent, and saving it answers the same shares; `techPercent` 101 is 400", async () => {
      const { preview, post, writes } = setup();

      const response = await preview(JOB, "&techPercent=40");
      await post(JOB, { techPercent: 40 });
      const tooBig = await preview(JOB, "&techPercent=101");

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        preview: {
          techPercent: 35,
          now: { amountCents: 20000, techShareCents: 9600, businessShareCents: 10400 },
          after: {
            amountCents: 20000,
            techShareCents: 10400,
            businessShareCents: 9600,
            businessKeepsCents: 9600,
          },
        },
      });
      expect(writes).toEqual([
        expect.objectContaining({ tech_share_cents: 10400, business_share_cents: 9600 }),
      ]);
      expect(tooBig.status).toBe(400);
      expect((await errorOf(tooBig)).code).toBe("validation_failed");
    });

    it("Given an empty `?techPercent=`, when previewed, then it counts as not sent (not 0%): 200 with `after` null", async () => {
      const { preview } = setup();

      const response = await preview(JOB, "&techPercent=");

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ preview: { techPercent: 35, after: null } });
    });
  });
});
