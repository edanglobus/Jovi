import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ON_THE_WAY_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const DANS_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
/** An arrived job of Ann's with a job percent of 50 (her own is 35, the default 40). */
const JOB_PERCENT_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";

const callers: Record<string, Caller> = {
  ann: {
    userId: ANN,
    businesses: { [BUSINESS]: ["job.accept", "job.update_status", "job.close"] },
  },
  helper: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

const savedJob = (status: string) => ({
  id: JOB,
  business_id: BUSINESS,
  number: 1042,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status,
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
});

/** Saves money as jobs.close_job would and answers it back in snake case. */
function closedAnswer(params: readonly unknown[]) {
  const [, , result, money, reason] = params;
  const m = money ? JSON.parse(String(money)) : null;
  return {
    outcome: "closed",
    job: savedJob(result === "done" ? "done" : "canceled"),
    close: {
      result,
      closed_at: "2026-12-14T04:00:00+00:00",
      closed_by: ANN,
      cancel_reason: reason ?? null,
      money: m && {
        ...m,
        tax_cents: m.tax_cents ?? 0,
        parts_cents: m.parts.reduce(
          (sum: number, p: { cost_cents: number }) => sum + p.cost_cents,
          0,
        ),
      },
    },
  };
}

/** Answers jobs.close_view: Dan's job is not Ann's; an on the way job can't be done. */
function viewAnswer(params: readonly unknown[]) {
  const [, job, result] = params;
  if (job === DANS_JOB) return { outcome: "not_found" };
  if (job === ON_THE_WAY_JOB && result === "done") return { outcome: "illegal" };
  const jobPercent = job === JOB_PERCENT_JOB ? 50 : null;
  return {
    outcome: "ready",
    tech_id: ANN,
    tech_percent: 35,
    business_percent: 40,
    job_percent: jobPercent,
    job_type_percent: null,
    tech_owns: false,
    tax_basis_points: null,
    tech_shares_tax: false,
  };
}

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

function setup() {
  const keys = fakeKeys();
  let closes = 0;
  let closed: object | undefined;
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_idempotency_key")) return [{ claim: keys.claim(params) }];
    if (text.includes("save_idempotency_answer")) keys.save(params);
    if (text.includes("close_view")) return [{ answer: viewAnswer(params) }];
    // B124: jobs.save_customer_email answers {outcome: saved, customer} with the saved email.
    if (text.includes("save_customer_email")) {
      const customer = {
        id: "0193b6a0-7c00-7000-8000-0000000000f1",
        business_id: BUSINESS,
        phone: "+15551234567",
        name: "Carla",
        last_address: "1 Main St",
        job_count: 1,
        email: params[2],
        company: null,
        properties: [],
      };
      return [{ answer: { outcome: "saved", customer } }];
    }
    if (text.includes("close_job")) {
      closes += 1;
      closed = closedAnswer(params);
      return [{ answer: closed }];
    }
    // B407: a repeat reads the saved close again.
    if (text.includes("closed_job")) return [{ answer: { ...closed, outcome: "found" } }];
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
  const post = (job: string, body: unknown, { token = "ann", key = KEY as string | null } = {}) =>
    app.request(`/v1/jobs/${job}/close`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        ...(key ? { "idempotency-key": key } : {}),
      },
      body: JSON.stringify(body),
    });
  return { post, db, closes: () => closes };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const done = (change: Record<string, unknown> = {}) => ({
  businessId: BUSINESS,
  result: "done",
  amountCents: 20000,
  parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
  paymentMethod: "cash",
  ...change,
});

describe("POST /v1/jobs/{jobId}/close", () => {
  it("given a tech with an arrived job, when they post a done close, then they get 200 with the job done and the money split", async () => {
    const { post } = setup();
    const response = await post(JOB, done());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { id: JOB, status: "done" },
      close: {
        result: "done",
        closedBy: ANN,
        money: {
          amountCents: 20000,
          partsCents: 4000,
          paidTo: "tech",
          techPercent: 35,
          techShareCents: 9600,
          businessShareCents: 10400,
          balanceChangeCents: -10400,
        },
      },
    });
  });

  it("given a job at 50% and a tech at 35%, when the tech closes it for $200 with $40 parts paid by the tech, then the saved split uses the job percent 50 and the tech share is $120", async () => {
    const { post, db } = setup();
    const response = await post(JOB_PERCENT_JOB, done({ paymentMethod: "card" }));

    const saved = JSON.parse(
      String(db.calls.find((call) => call.text.includes("close_job"))?.params[3]),
    );
    expect(response.status).toBe(200);
    expect(saved).toMatchObject({
      tech_percent: 50,
      tech_share_cents: 12000,
      business_share_cents: 8000,
    });
  });

  it("given no paidTo, when the method is card, then the business received the money; when cash, the tech did", async () => {
    const { post } = setup();
    const card = await post(JOB, done({ paymentMethod: "card" }));
    const cash = await post(JOB, done(), { key: "0193b6a0-7c00-7000-8000-0000000000f8" });

    expect(await card.json()).toMatchObject({
      close: { money: { paidTo: "business", balanceChangeCents: 9600 } },
    });
    expect(await cash.json()).toMatchObject({ close: { money: { paidTo: "tech" } } });
  });

  it("given a customer canceled close with a reason, when posted, then they get 200 with the job canceled and money null; without a reason it is 400", async () => {
    const { post } = setup();
    const canceled = {
      businessId: BUSINESS,
      result: "customer_canceled",
      cancelReason: "No one home",
    };
    const response = await post(JOB, canceled);
    const noReason = await post(
      JOB,
      { businessId: BUSINESS, result: "customer_canceled" },
      {
        key: "0193b6a0-7c00-7000-8000-0000000000f8",
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { status: "canceled" },
      close: { result: "customer_canceled", cancelReason: "No one home", money: null },
    });
    expect(noReason.status).toBe(400);
  });

  it.each([
    ["amountCents", { amountCents: 10.5 }],
    ["amountCents", { amountCents: -1 }],
    ["amountCents", { amountCents: 10_000_001 }],
    [
      "parts.0.quantity",
      { parts: [{ name: "Cylinder", quantity: 0, costCents: 1, paidBy: "tech" }] },
    ],
    ["paymentMethod", { paymentMethod: "bitcoin" }],
  ])("given a bad %s, when posted, then the answer is 400 at that field", async (path, change) => {
    const { post, closes } = setup();
    const response = await post(JOB, done(change));

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.map((d) => d.path)).toContain(path);
    expect(closes()).toBe(0);
  });

  it("given no Idempotency-Key or one that is not a UUID, when posted, then the answer is 400 idempotency_key_required", async () => {
    const { post } = setup();
    const missing = await post(JOB, done(), { key: null });
    const bad = await post(JOB, done(), { key: "abc" });

    expect([missing.status, bad.status]).toEqual([400, 400]);
    expect((await errorOf(missing)).code).toBe("idempotency_key_required");
    expect((await errorOf(bad)).code).toBe("idempotency_key_required");
  });

  it("given the same key and body again, when posted, then the first answer comes back and the job closes once; another body is 409 idempotency_key_reused", async () => {
    const { post, closes } = setup();
    const first = await post(JOB, done());
    const again = await post(JOB, done());
    const other = await post(JOB, done({ amountCents: 30000 }));

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    expect(closes()).toBe(1);
    expect(other.status).toBe(409);
    expect((await errorOf(other)).code).toBe("idempotency_key_reused");
  });

  it("given a job that can't close from its status, when posted, then the answer is 409 illegal_status_change", async () => {
    const { post } = setup();
    const response = await post(ON_THE_WAY_JOB, done());

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it("given a caller without job.close, when they post, then the answer is 403; a business they are not in or another tech's job is 404", async () => {
    const { post, db } = setup();
    const helper = await post(JOB, done(), { token: "helper" });
    const outside = await post(JOB, done({ businessId: OTHER_BUSINESS }));
    const dans = await post(DANS_JOB, done());

    expect(helper.status).toBe(403);
    expect(outside.status).toBe(404);
    expect(dans.status).toBe(404);
    expect(db.calls.filter((call) => call.text.includes("close_job"))).toHaveLength(0);
  });

  it("Given parts that cost more than the amount and no confirm, when the job is closed done, then it is refused with 409 `parts_above_amount_not_confirmed` and nothing is written", async () => {
    const { post, closes } = setup();
    const response = await post(JOB, done({ amountCents: 3000 }));
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("parts_above_amount_not_confirmed");
    expect(closes()).toBe(0);
  });

  it("Given a refused close for missing confirm, when the same Idempotency-Key is sent again with the confirm, then the job closes once", async () => {
    const { post, closes } = setup();
    const refused = await post(JOB, done({ amountCents: 3000 }));
    const confirmed = await post(JOB, done({ amountCents: 3000, confirmPartsAboveAmount: true }));
    const again = await post(JOB, done({ amountCents: 3000, confirmPartsAboveAmount: true }));

    expect(refused.status).toBe(409);
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({
      close: { money: { techShareCents: 3650, businessShareCents: -650 } },
    });
    expect(again.status).toBe(200);
    expect(closes()).toBe(1);
  });

  // Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185)
  it("given a tech with an arrived job, when they close it done, then the answer's job carries its number", async () => {
    const { post } = setup();

    const response = await post(JOB, done());

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { number?: number } };
    expect(answer.job.number).toBe(1042);
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). Optional customer email at close.
describe("POST /v1/jobs/{jobId}/close with customerEmail", () => {
  const emailSaves = (db: ReturnType<typeof setup>["db"]) =>
    db.calls.filter((call) => call.text.includes("save_customer_email"));

  it("Given a tech with their own arrived job, when they close it done with customerEmail, then the job's customer is saved with that email", async () => {
    const { post, db } = setup();

    const response = await post(JOB, done({ customerEmail: " Dana@Example.COM " }));

    expect(response.status).toBe(200);
    const saves = emailSaves(db);
    expect(saves).toHaveLength(1);
    expect(saves[0]?.userId).toBe(ANN);
    expect(saves[0]?.params.slice(0, 3)).toEqual([BUSINESS, JOB, "dana@example.com"]);
    const close = db.calls.findIndex((call) => call.text.includes("close_job"));
    expect(db.calls.indexOf(saves[0] as never)).toBeGreaterThan(close);
  });

  it("Given a done close with customerEmail, when the same Idempotency-Key is sent again, then the same answer comes back and the email is written once", async () => {
    const { post, db, closes } = setup();

    const first = await post(JOB, done({ customerEmail: "dana@example.com" }));
    const again = await post(JOB, done({ customerEmail: "dana@example.com" }));

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    expect(closes()).toBe(1);
    expect(emailSaves(db)).toHaveLength(1);
  });

  it("Given a done close with customerEmail, when it is answered, then the close answer has no email in it", async () => {
    const { post, db } = setup();

    const response = await post(JOB, done({ customerEmail: "dana@example.com" }));

    expect(response.status).toBe(200);
    expect(emailSaves(db)).toHaveLength(1);
    const text = await response.text();
    expect(text).not.toContain("dana@example.com");
    expect(text).not.toContain("email");
  });

  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1008)
  it("Given a service fee or a customer price of 0 or below, when it is sent, then it answers 400 and the job stays open", async () => {
    const { post, closes } = setup();
    const part = { name: "Deadbolt", quantity: 1, costCents: 4000, paidBy: "tech" };

    for (const wrong of [0, -100]) {
      expect((await post(JOB, done({ serviceFeeCents: wrong }))).status).toBe(400);
      const parts = [{ ...part, customerCents: wrong }];
      expect((await post(JOB, done({ parts }))).status).toBe(400);
    }
    expect(closes()).toBe(0);
  });

  it("Given a done close with a bad customerEmail, when it is sent, then it answers 400 validation_failed and the job stays open", async () => {
    const { post, db, closes } = setup();

    const response = await post(JOB, done({ customerEmail: "dana@" }));

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["customerEmail"]);
    expect(closes()).toBe(0);
    expect(emailSaves(db)).toHaveLength(0);
  });

  it("Given a tech without customer.view, when they close their job done with customerEmail, then the email is saved and nothing in the answer shows the customer's email", async () => {
    const { post, db } = setup();

    const response = await post(JOB, done({ customerEmail: "dana@example.com" }));

    expect(callers.ann?.businesses[BUSINESS]).not.toContain("customer.view");
    expect(response.status).toBe(200);
    expect(emailSaves(db)).toHaveLength(1);
    expect(await response.text()).not.toContain("dana@example.com");
  });
});
