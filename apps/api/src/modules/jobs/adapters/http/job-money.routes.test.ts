// Spec: agent-os/specs/2026-12-21-1030-past-job-full (B316), "API: getJobMoney" and
// "Permissions", through createApp().request() with a fake database.
// Assumed door (the builder writes it): adapters/db/job-money.repo.ts runs
//   `select jobs.job_money($1, $2) as answer` with [businessId, jobId] as the caller, and the
//   function answers { outcome: "not_found" } | { outcome: "illegal" } | { outcome: "found",
//   money: { amount_cents, payment_method, paid_to, tech_percent, tech_name, business_name,
//   tech_share_cents, business_share_cents, parts_by_tech_cents, parts_by_business_cents } }.
//   The saved shares come from jobs.jobs; application/get-job-money.ts answers each cut as that
//   side's share less the parts it paid (the API does the money math, not the phone).
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

const CASH_JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TWO_HUNDRED_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const LOSS_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
const BOTH_PARTS_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
const NO_PARTS_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
const CORRECTED_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";
const CARD_JOB = "0193b6a0-7c00-7000-8000-0000000000c7";
const LEFT_TECH_JOB = "0193b6a0-7c00-7000-8000-0000000000c8";
const PERCENT_40_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const OPEN_JOB = "0193b6a0-7c00-7000-8000-0000000000d1";
const CANCELED_JOB = "0193b6a0-7c00-7000-8000-0000000000d2";
const OTHER_BUSINESS_JOB = "0193b6a0-7c00-7000-8000-0000000000d3";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000d9";
const RECEIPT_SENT_JOB = "0193b6a0-7c00-7000-8000-0000000000e1";
const LOWERED_JOB = "0193b6a0-7c00-7000-8000-0000000000e3";
const OTHER_BUSINESS_RECEIPT_JOB = "0193b6a0-7c00-7000-8000-0000000000e2";
// As Postgres writes a timestamptz in jsonb; the API answers it as ISO UTC.
const RECEIPT_SENT_AT_SQL = "2026-12-18T03:31:05.123+00:00";
const RECEIPT_SENT_AT = "2026-12-18T03:31:05.123Z";

const callers: Record<string, Caller> = {
  owner: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["job.view_all", "team.manage", "job.change_amount_after_close"] },
  },
  tech: {
    userId: DANI,
    businesses: { [BUSINESS]: ["job.accept", "job.update_status", "job.close"] },
  },
  // Held job.view_all when the token was issued; the database says it is off now.
  turnedOff: { userId: MIKE, businesses: { [BUSINESS]: ["job.view_all"] } },
};

const saved = (parts: Record<string, unknown> = {}) => ({
  amount_cents: 15000,
  payment_method: "cash",
  paid_to: "tech",
  tech_percent: 35,
  tech_name: "Dani",
  business_name: "Bright Home",
  tech_share_cents: 6875,
  tax_basis_points: null,
  tax_cents: 0,
  tech_shares_tax: false,
  business_share_cents: 8125,
  parts_by_tech_cents: 2500,
  parts_by_business_cents: 0,
  // B319: jobs.job_money answers when the receipt email went out (null: none sent).
  receipt_sent_at: null,
  ...parts,
});

// Shares as jobs.close_job saves them: parts back to the payer, the rest by percent.
const savedMoney: Record<string, ReturnType<typeof saved>> = {
  [CASH_JOB]: saved(),
  [TWO_HUNDRED_JOB]: saved({
    amount_cents: 20000,
    tech_share_cents: 9600,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: 10400,
    parts_by_tech_cents: 4000,
  }),
  [LOSS_JOB]: saved({
    amount_cents: 4000,
    tech_share_cents: 4650,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: -650,
    parts_by_tech_cents: 5000,
  }),
  [BOTH_PARTS_JOB]: saved({
    tech_share_cents: 6525,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: 8475,
    parts_by_tech_cents: 2500,
    parts_by_business_cents: 1000,
  }),
  [NO_PARTS_JOB]: saved({
    tech_share_cents: 5250,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: 9750,
    parts_by_tech_cents: 0,
  }),
  // Closed for $150, then the owner corrected it to $200 (split again with the same parts).
  [CORRECTED_JOB]: saved({
    amount_cents: 20000,
    tech_share_cents: 8625,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: 11375,
  }),
  [CARD_JOB]: saved({ payment_method: "card", paid_to: "business" }),
  [LEFT_TECH_JOB]: saved({ tech_name: null }),
  [PERCENT_40_JOB]: saved({ tech_percent: 40, tech_share_cents: 7000, business_share_cents: 8000 }),
  // A fee and a priced part, then an amount too low to hold them (B1008).
  [LOWERED_JOB]: {
    ...saved(),
    customer_lines: null,
    parts: [
      { name: "Deadbolt", quantity: 1, cost_cents: 2500, paid_by: "tech", customer_cents: 20000 },
    ],
  } as ReturnType<typeof saved>,
  [RECEIPT_SENT_JOB]: saved({ receipt_sent_at: RECEIPT_SENT_AT_SQL }),
};

function setup() {
  const db = createFakeDb((text, params) => {
    if (!text.includes("job_money")) return [{}];
    const [businessId, jobId] = params.map(String);
    if (businessId !== BUSINESS) return [{ answer: { outcome: "not_found" } }];
    if (jobId === OPEN_JOB || jobId === CANCELED_JOB) return [{ answer: { outcome: "illegal" } }];
    const money = savedMoney[String(jobId)];
    return [{ answer: money ? { outcome: "found", money } : { outcome: "not_found" } }];
  });
  // The live check: job.view_all turned off for Mike makes the database answer not_found.
  const liveDb = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
  const appWith = (database: typeof db) =>
    createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async (token) => {
        const found = callers[token];
        if (!found) throw new Error("unknown test token");
        return found;
      },
      db: database,
    });
  const app = appWith(db);
  const live = appWith(liveDb);
  const ask = (job: string, { business = BUSINESS, token = "owner" } = {}) =>
    app.request(`/v1/jobs/${job}/money?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  const askLive = (job: string, token: string) =>
    live.request(`/v1/jobs/${job}/money?businessId=${BUSINESS}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  const askSignedOut = (job: string) => app.request(`/v1/jobs/${job}/money?businessId=${BUSINESS}`);
  return { ask, askLive, askSignedOut, db, liveDb };
}

interface MoneyAnswer {
  money: Record<string, unknown>;
}

const moneyOf = async (response: Response) => ((await response.json()) as MoneyAnswer).money;
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}/money (B316)", () => {
  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1008)
  it("Given the amount is too low for its fee and parts, then no part sold for more than it cost", async () => {
    const { ask } = setup();
    const money = await moneyOf(await ask(LOWERED_JOB));
    expect(money).toMatchObject({ customerLines: null, partsAboveCostCents: 0 });
    expect(money.parts).toHaveLength(1);
  });

  it("Given a done job of $150, parts $25 paid by the tech, cash, tech percent 35%, when the owner asks for its money, then the answer is 200 with amount 15000, `cash`, paid to `tech`, percent 35, the tech's and the business's names, parts by tech 2500, parts by business 0, tech cut 4375 and business cut 8125", async () => {
    const { ask, db } = setup();

    const response = await ask(CASH_JOB);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      money: {
        amountCents: 15000,
        taxBasisPoints: null,
        taxCents: 0,
        totalCents: 15000,
        paymentMethod: "cash",
        paidTo: "tech",
        techPercent: 35,
        businessPercent: 65,
        techName: "Dani",
        businessName: "Bright Home",
        customerLines: null,
        parts: [],
        partsAboveCostCents: 0,
        partsByTechCents: 2500,
        partsByBusinessCents: 0,
        techCutCents: 4375,
        businessCutCents: 8125,
        receiptSentAt: null,
      },
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, CASH_JOB] });
  });

  it("Given a done job with tech percent 40%, when the owner asks, then `businessPercent` is 60 (the API words both percents, the phone does no math)", async () => {
    const { ask } = setup();

    const response = await ask(PERCENT_40_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({ techPercent: 40, businessPercent: 60 });
  });

  it("Given a done job of $200, parts $40 paid by the tech, tech percent 35%, when the owner asks, then the tech cut is 5600 and the business cut is 10400 (shares $96 and $104 less the tech's parts)", async () => {
    const { ask } = setup();

    const response = await ask(TWO_HUNDRED_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({
      amountCents: 20000,
      partsByTechCents: 4000,
      techCutCents: 5600,
      businessCutCents: 10400,
    });
  });

  it("Given a done job of $40, parts $50 paid by the tech, tech percent 35%, when the owner asks, then the tech cut is -350 and the business cut is -650 (the leftover cent of loss goes to the business)", async () => {
    const { ask } = setup();

    const response = await ask(LOSS_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({
      amountCents: 4000,
      partsByTechCents: 5000,
      techCutCents: -350,
      businessCutCents: -650,
    });
  });

  it("Given parts paid by both the tech and the business, when the owner asks, then each payer's parts are answered apart and each cut is its share less its own parts", async () => {
    const { ask } = setup();

    const response = await ask(BOTH_PARTS_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({
      partsByTechCents: 2500,
      partsByBusinessCents: 1000,
      techCutCents: 6525 - 2500,
      businessCutCents: 8475 - 1000,
    });
  });

  it("Given a done job with no parts, when the owner asks, then both parts totals are 0 and the two cuts add up to the amount", async () => {
    const { ask } = setup();

    const response = await ask(NO_PARTS_JOB);

    expect(response.status).toBe(200);
    const money = await moneyOf(response);
    expect(money).toMatchObject({ partsByTechCents: 0, partsByBusinessCents: 0 });
    expect(Number(money.techCutCents) + Number(money.businessCutCents)).toBe(money.amountCents);
  });

  it("Given a done job whose amount the owner corrected, when the owner asks, then the corrected amount and its new split are answered", async () => {
    const { ask } = setup();

    const response = await ask(CORRECTED_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({
      amountCents: 20000,
      techCutCents: 6125,
      businessCutCents: 11375,
    });
  });

  it("Given a done job paid by card, when the owner asks, then the answer has `card` and paid to `business`", async () => {
    const { ask } = setup();

    const response = await ask(CARD_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({ paymentMethod: "card", paidTo: "business" });
  });

  it("Given the tech of the job is no longer a member, when the owner asks, then `techName` is null and the money is still answered", async () => {
    const { ask } = setup();

    const response = await ask(LEFT_TECH_JOB);

    expect(response.status).toBe(200);
    expect(await moneyOf(response)).toMatchObject({
      techName: null,
      amountCents: 15000,
      techCutCents: 4375,
      businessCutCents: 8125,
    });
  });

  it("Given an open job (new to arrived), when the owner asks, then the answer is 409 `illegal_status_change`", async () => {
    const { ask } = setup();

    const response = await ask(OPEN_JOB);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });

  it("Given a customer canceled job, when the owner asks, then the answer is 409 `illegal_status_change`", async () => {
    const { ask } = setup();

    const response = await ask(CANCELED_JOB);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("illegal_status_change");
  });
});

describe("GET /v1/jobs/{jobId}/money permissions (B316)", () => {
  it("Given an owner of business A, when they ask for the money of a business B job, then the answer is 404 `not_found`", async () => {
    const { ask, db } = setup();
    const own = await ask(CASH_JOB);

    const sameBusiness = await ask(OTHER_BUSINESS_JOB);
    const otherBusiness = await ask(OTHER_BUSINESS_JOB, { business: OTHER_BUSINESS });

    expect(own.status).toBe(200);
    expect(sameBusiness.status).toBe(404);
    expect((await errorOf(sameBusiness)).code).toBe("not_found");
    expect(otherBusiness.status).toBe(404);
    expect((await errorOf(otherBusiness)).code).toBe("not_found");
    expect(db.calls.map((call) => call.params[0])).not.toContain(OTHER_BUSINESS);
  });

  it("Given a tech, when they ask for the money of their own done job, then the answer is 403 `permission_denied`", async () => {
    const { ask, db } = setup();

    const response = await ask(CASH_JOB, { token: "tech" });

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toContain("techCutCents");
    expect(db.calls).toHaveLength(0);
  });

  it("Given a member whose `job.view_all` was turned off after the token was issued, when they ask, then the answer is 404 `not_found` (checked live)", async () => {
    const { askLive, liveDb } = setup();

    const response = await askLive(CASH_JOB, "turnedOff");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(liveDb.calls[0]).toMatchObject({ userId: MIKE, params: [BUSINESS, CASH_JOB] });
  });

  it("Given no such job, or a deleted job, when the owner asks, then the answer is 404 `not_found`", async () => {
    const { ask, db } = setup();
    const own = await ask(CASH_JOB);

    const response = await ask(MISSING_JOB);

    expect(own.status).toBe(200);
    expect(db.calls[1]).toMatchObject({ userId: OLIVE, params: [BUSINESS, MISSING_JOB] });
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("Given no sign-in, when anyone asks, then the answer is 401 `not_signed_in`", async () => {
    const { ask, askSignedOut, db } = setup();
    const signedIn = await ask(CASH_JOB);
    const callsBefore = db.calls.length;

    const response = await askSignedOut(CASH_JOB);

    expect(signedIn.status).toBe(200);
    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
    expect(db.calls).toHaveLength(callsBefore);
  });
});

// B319: getJobMoney answers `receiptSentAt` for Past job's Timeline card.
// Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark
describe("GET /v1/jobs/{jobId}/money receiptSentAt (B319)", () => {
  it("Given a done job whose receipt email was sent, when the owner asks for its money, then `receiptSentAt` is the time it was sent", async () => {
    const { ask } = setup();

    const response = await ask(RECEIPT_SENT_JOB);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await moneyOf(response)).toEqual({
      amountCents: 15000,
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 15000,
      paymentMethod: "cash",
      paidTo: "tech",
      techPercent: 35,
      businessPercent: 65,
      techName: "Dani",
      businessName: "Bright Home",
      customerLines: null,
      parts: [],
      partsAboveCostCents: 0,
      partsByTechCents: 2500,
      partsByBusinessCents: 0,
      techCutCents: 4375,
      businessCutCents: 8125,
      receiptSentAt: RECEIPT_SENT_AT,
    });
  });

  it("Given a done job with no receipt sent, when the owner asks, then `receiptSentAt` is null and the rest of the money is as before", async () => {
    const { ask } = setup();

    const response = await ask(CASH_JOB);

    expect(response.status, await response.clone().text()).toBe(200);
    const money = await moneyOf(response);
    expect(money).toHaveProperty("receiptSentAt", null);
    expect(money).toMatchObject({
      amountCents: 15000,
      paymentMethod: "cash",
      techCutCents: 4375,
      businessCutCents: 8125,
    });
  });
});

describe("GET /v1/jobs/{jobId}/money receiptSentAt permissions (B319)", () => {
  function setupWithOtherBusiness() {
    const db = createFakeDb((text, params) => {
      if (!text.includes("job_money")) return [{}];
      const [businessId, jobId] = params.map(String);
      // Olive is not in business B, and B's job is not in A: both answer not_found.
      const money = businessId === BUSINESS ? savedMoney[String(jobId)] : undefined;
      return [{ answer: money ? { outcome: "found", money } : { outcome: "not_found" } }];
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
    const ask = (job: string, { business = BUSINESS, token = "owner" } = {}) =>
      app.request(`/v1/jobs/${job}/money?businessId=${business}`, {
        headers: { authorization: `Bearer ${token}` },
      });
    return { ask, db };
  }

  it("Given an owner of business A, when they ask for the money of a business B job with a receipt sent, then the answer is 404 `not_found`", async () => {
    const { ask } = setupWithOtherBusiness();
    const own = await ask(RECEIPT_SENT_JOB);

    const inOwnBusiness = await ask(OTHER_BUSINESS_RECEIPT_JOB);
    const inOtherBusiness = await ask(OTHER_BUSINESS_RECEIPT_JOB, { business: OTHER_BUSINESS });

    expect(own.status, await own.clone().text()).toBe(200);
    expect((await moneyOf(own)).receiptSentAt).toBe(RECEIPT_SENT_AT);
    for (const response of [inOwnBusiness, inOtherBusiness]) {
      expect(response.status).toBe(404);
      const text = await response.text();
      expect(JSON.parse(text).error.code).toBe("not_found");
      expect(text).not.toContain("receiptSentAt");
    }
  });

  it("Given a tech, when they ask for the money of their own done job, then the answer is 403 `permission_denied`", async () => {
    const { ask, db } = setupWithOtherBusiness();

    const response = await ask(RECEIPT_SENT_JOB, { token: "tech" });

    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toContain("receiptSentAt");
    expect(db.calls).toHaveLength(0);
  });
});
