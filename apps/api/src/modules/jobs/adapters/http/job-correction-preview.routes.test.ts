// Spec: agent-os/specs/2026-12-18-2300-web-owner-correction (B240)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ARRIVED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.change_amount_after_close"] } },
  dani: { userId: DANI, businesses: { [BUSINESS]: ["job.close", "balance.view_own"] } },
};

/** The design's job: $420 cash to Dani, $60 parts the business paid, 35%. */
const saved = {
  amount_cents: 42000,
  tech_share_cents: 12600,
  tax_basis_points: null,
  tax_cents: 0,
  tech_shares_tax: false,
  business_share_cents: 29400,
  tech_percent: 35,
  paid_to: "tech",
  parts: [{ cost_cents: 6000, paid_by: "business" }],
};

function setup(view = saved) {
  const writes: unknown[] = [];
  const db = createFakeDb((text, params) => {
    if (text.includes("correction_peek")) {
      if (params[1] === ARRIVED_JOB) return [{ answer: { outcome: "illegal" } }];
      if (params[1] === MISSING_JOB) return [{ answer: { outcome: "not_found" } }];
      return [{ answer: { outcome: "ready", ...view } }];
    }
    if (text.includes("claim_idempotency_key")) return [{ claim: { outcome: "new" } }];
    if (text.includes("correct_view")) {
      const { tech_percent, paid_to, parts, tax_basis_points, tech_shares_tax } = view;
      const tax = { tax_basis_points, tech_shares_tax };
      return [{ answer: { outcome: "ready", tech_percent, paid_to, ...tax, parts } }];
    }
    if (text.includes("correct_amount")) {
      const money = JSON.parse(String(params[2]));
      writes.push(money);
      return [{ answer: { outcome: "not_found" } }];
    }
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
  const get = (
    job: string,
    {
      amount,
      business = BUSINESS,
      token = "olive",
    }: { amount?: string; business?: string; token?: string } = {},
  ) =>
    app.request(
      `/v1/jobs/${job}/correction-preview?businessId=${business}${amount === undefined ? "" : `&amountCents=${amount}`}`,
      { headers: { authorization: `Bearer ${token}` } },
    );
  const correct = (amountCents: number) =>
    app.request(`/v1/jobs/${JOB}/correct-amount`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer olive",
        "idempotency-key": KEY,
      },
      body: JSON.stringify({ businessId: BUSINESS, amountCents, reason: "Price fixed" }),
    });
  return { get, correct, db, writes };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}/correction-preview", () => {
  it("given the owner and a done job, when they call previewJobCorrection without an amount, then 200 with the saved amount and shares as now, after null", async () => {
    const { get, db } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      preview: {
        techPercent: 35,
        partsCents: 6000,
        paidTo: "tech",
        now: {
          amountCents: 42000,
          taxBasisPoints: null,
          taxCents: 0,
          totalCents: 42000,
          techShareCents: 12600,
          businessShareCents: 29400,
          businessKeepsCents: 23400,
        },
        after: null,
      },
    });
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB]);
  });

  it("given the owner and a new amount, when they preview, then after holds the split the correction would save (parts back, then the percent), and saving that amount answers the same shares", async () => {
    const { get, correct, writes } = setup();

    const response = await get(JOB, { amount: "38000" });
    await correct(38000);

    // 38000 - 6000 = 32000; Dani 35% = 11200; the business keeps the rest.
    const after = {
      amountCents: 38000,
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 38000,
      techShareCents: 11200,
      businessShareCents: 26800,
      businessKeepsCents: 20800,
    };
    expect(response.status).toBe(200);
    expect(((await response.json()) as { preview: { after: unknown } }).preview.after).toEqual(
      after,
    );
    expect(writes).toEqual([
      {
        amount_cents: 38000,
        tech_share_cents: 11200,
        tax_basis_points: null,
        business_share_cents: 26800,
        balance_change_cents: -26800,
        reason: "Price fixed",
      },
    ]);
  });

  it("given parts that cost more than the new amount, when they preview, then the loss is shared the same way (a share may be below zero)", async () => {
    const { get } = setup();

    const response = await get(JOB, { amount: "4000" });

    // 4000 - 6000 = -2000; Dani's 35% of the loss is -700.
    expect(((await response.json()) as { preview: { after: unknown } }).preview.after).toEqual({
      amountCents: 4000,
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 4000,
      techShareCents: -700,
      businessShareCents: 4700,
      businessKeepsCents: -1300,
    });
  });

  it("given a job not done, when previewed, then 409 illegal_status_change", async () => {
    const { get } = setup();

    const response = await get(ARRIVED_JOB, { amount: "100" });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it.each(["12.5", "-1", "10000001", "ten"])(
    "given a bad amount (%s: not whole cents, below zero, too big), when previewed, then 400",
    async (amount) => {
      const { get, db } = setup();

      const response = await get(JOB, { amount });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toHaveLength(0);
    },
  );

  it("given a tech, when they preview, then 403; a job of another business is 404", async () => {
    const { get, db } = setup();

    const tech = await get(JOB, { token: "dani" });
    const other = await get(JOB, { business: OTHER_BUSINESS });
    const missing = await get(MISSING_JOB);

    expect(tech.status).toBe(403);
    expect(other.status).toBe(404);
    expect(missing.status).toBe(404);
    expect((await errorOf(missing)).code).toBe("not_found");
    // Only the owner's own business reaches the database.
    expect(db.calls.map((call) => call.params)).toEqual([[BUSINESS, MISSING_JOB]]);
  });
});
