// Spec: agent-os/specs/2026-12-14-2105-close-split-preview (B90 close split preview)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a4";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";

/** Ann's arrived job: her percent 35, the business default 40. */
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
/** Arrived, Ann's percent 35, the default 40, and a job percent of 50. */
const JOB_PERCENT_JOB = "0193b6a0-7c00-7000-8000-0000000000c5";
/** B298: arrived, Ann's percent 30, the default 35, the job's type at 40. */
const TYPE_JOB = "0193b6a0-7c00-7000-8000-0000000000c6";
/** Arrived, the tech has no percent: the business default 40. */
const DEFAULT_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
/** Arrived, no tech percent and no business default: 35. */
const NO_PERCENT_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
/** Arrived, Ann's with her percent 30 in the owner's business view. */
const OWNER_SEES_JOB = "0193b6a0-7c00-7000-8000-0000000000c4";
/** Arrived, the tech is an owner who has a percent of 30 (B641). */
const OWNERS_OWN_JOB = "0193b6a0-7c00-7000-8000-0000000000c7";
const DANS_JOB = "0193b6a0-7c00-7000-8000-0000000000d1";
const DELETED_JOB = "0193b6a0-7c00-7000-8000-0000000000d2";
const EVES_JOB = "0193b6a0-7c00-7000-8000-0000000000d4";
/** No job has this id. */
const UNKNOWN_JOB = "0193b6a0-7c00-7000-8000-0000000000d9";
/** Jobs not arrived: new, offered, accepted, on the way, done, canceled. */
const NOT_ARRIVED = ["e1", "e2", "e3", "e4", "e5", "e6"].map(
  (n) => `0193b6a0-7c00-7000-8000-0000000000${n}`,
);

const callers: Record<string, Caller> = {
  ann: {
    userId: ANN,
    businesses: { [BUSINESS]: ["job.accept", "job.update_status", "job.close"] },
  },
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.close", "job.view_all"] } },
  helper: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  // Her token still lists job.close; the database's live check says no.
  eve: { userId: EVE, businesses: { [BUSINESS]: ["job.close"] } },
  // Owns the other business only, so every job above belongs to a business he is not in.
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.close", "job.view_all"] } },
};

const ready = (techPercent: number | null, businessPercent: number | null, techId = ANN) => ({
  outcome: "ready",
  tech_id: techId,
  tech_percent: techPercent,
  business_percent: businessPercent,
  job_percent: null,
  job_type_percent: null,
  tech_owns: false,
  tax_basis_points: null,
  tech_shares_tax: false,
});

/** Answers like ledger.close_preview_view and jobs.close_view (the same check and percents). */
function viewAnswer(params: readonly unknown[]) {
  const [business, job] = params;
  // Every job here is in BUSINESS; the database finds a job only inside the business asked.
  if (business !== BUSINESS || job === UNKNOWN_JOB) return { outcome: "not_found" };
  if (job === DANS_JOB || job === DELETED_JOB) return { outcome: "not_found" };
  if (NOT_ARRIVED.includes(String(job))) return { outcome: "illegal" };
  if (job === JOB_PERCENT_JOB) return { ...ready(35, 40), job_percent: 50 };
  if (job === TYPE_JOB) return { ...ready(30, 35), job_type_percent: 40, tech_owns: false };
  if (job === DEFAULT_JOB) return ready(null, 40);
  if (job === NO_PERCENT_JOB) return ready(null, null);
  if (job === OWNER_SEES_JOB) return ready(30, 40);
  if (job === OWNERS_OWN_JOB) return { ...ready(30, 40, OLIVE), tech_owns: true };
  return ready(35, 40);
}

/** Saves money as jobs.close_job would and answers it back in snake case. */
function closedAnswer(params: readonly unknown[]) {
  const m = JSON.parse(String(params[3]));
  return {
    outcome: "closed",
    job: {
      id: params[1],
      number: 1042,
      business_id: BUSINESS,
      customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
      job_type_id: "0193b6a0-7c00-7000-8000-0000000000f2",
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
    },
    close: {
      result: "done",
      closed_at: "2026-12-14T04:00:00+00:00",
      closed_by: ANN,
      cancel_reason: null,
      money: {
        ...m,
        parts_cents: m.parts.reduce(
          (sum: number, p: { cost_cents: number }) => sum + p.cost_cents,
          0,
        ),
      },
    },
  };
}

function setup() {
  const db = createFakeDb((text, params) => {
    if (text.includes("close_preview_view")) {
      if (params[1] === EVES_JOB) throw dbRefused();
      return [{ answer: viewAnswer(params) }];
    }
    if (text.includes("claim_idempotency_key")) return [{ claim: { outcome: "new" } }];
    if (text.includes("close_view")) return [{ answer: viewAnswer(params) }];
    if (text.includes("close_job")) return [{ answer: closedAnswer(params) }];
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
  const preview = (job: string, body: unknown, token = "ann") =>
    app.request(`/v1/jobs/${job}/close-preview`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  const close = (job: string, body: unknown) =>
    app.request(`/v1/jobs/${job}/close`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer ann",
        "idempotency-key": KEY,
      },
      body: JSON.stringify(body),
    });
  return { preview, close, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const previewOf = async (response: Response) =>
  ((await response.json()) as { preview: Record<string, unknown> }).preview;

/** The $200 job, $40 parts paid by the tech, cash. */
const body = (change: Record<string, unknown> = {}) => ({
  businessId: BUSINESS,
  amountCents: 20000,
  parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
  paymentMethod: "cash",
  ...change,
});

describe("POST /v1/jobs/{jobId}/close-preview", () => {
  it("Given the $200 job, $40 parts paid by the tech, 35% and cash, when the tech asks for the preview, then the answer is tech share $96, business share $104, tech parts $40, tech cut $56 and balance change -$104; paid to the business, the change is +$96", async () => {
    const { preview } = setup();

    const cash = await preview(JOB, body());
    const toBusiness = await preview(JOB, body({ paidTo: "business" }));

    expect(cash.status).toBe(200);
    expect(await cash.json()).toEqual({
      preview: {
        amountCents: 20000,
        taxBasisPoints: null,
        taxCents: 0,
        totalCents: 20000,
        partsCents: 4000,
        techPartsCents: 4000,
        paidTo: "tech",
        techPercent: 35,
        techCutCents: 5600,
        techShareCents: 9600,
        businessShareCents: 10400,
        balanceChangeCents: -10400,
      },
    });
    expect(await previewOf(toBusiness)).toMatchObject({
      paidTo: "business",
      techShareCents: 9600,
      balanceChangeCents: 9600,
    });
  });

  it("Given no `paidTo`, when the method is card, then the preview is paid to the business; when it is cash, check, Zelle or Venmo, to the tech", async () => {
    const { preview } = setup();

    const card = await previewOf(await preview(JOB, body({ paymentMethod: "card" })));
    const others = await Promise.all(
      ["cash", "check", "zelle", "venmo"].map(
        async (method) =>
          (await previewOf(await preview(JOB, body({ paymentMethod: method })))).paidTo,
      ),
    );

    expect(card.paidTo).toBe("business");
    expect(others).toEqual(["tech", "tech", "tech", "tech"]);
  });

  it("Given a tech percent and a business default, when the preview is asked, then the tech's percent is used; with no tech percent the business default; with neither, 35", async () => {
    const { preview } = setup();

    const own = await previewOf(await preview(JOB, body()));
    const byDefault = await previewOf(await preview(DEFAULT_JOB, body()));
    const neither = await previewOf(await preview(NO_PERCENT_JOB, body()));

    expect([own.techPercent, byDefault.techPercent, neither.techPercent]).toEqual([35, 40, 35]);
    expect(byDefault).toMatchObject({ techCutCents: 6400, techShareCents: 10400 });
  });

  it("Given a job at 50%, when the close preview is asked, then it shows techPercent 50 and the shares close would write", async () => {
    const { preview } = setup();

    const answer = await previewOf(await preview(JOB_PERCENT_JOB, body()));

    expect(answer).toMatchObject({
      techPercent: 50,
      techCutCents: 8000,
      techShareCents: 12000,
      businessShareCents: 8000,
    });
  });

  it("Given an amount with a leftover cent, when the preview is asked, then the leftover cent goes to the business and the shares add up to the amount", async () => {
    const { preview } = setup();

    const answer = await previewOf(await preview(JOB, body({ amountCents: 10001, parts: [] })));

    expect(answer).toMatchObject({ techShareCents: 3500, businessShareCents: 6501 });
    expect(Number(answer.techShareCents) + Number(answer.businessShareCents)).toBe(10001);
  });

  it("Given parts that cost more than the amount, when the preview is asked with no confirm flag, then it answers 200 with the loss shared by the percent (the tech's part rounds toward zero)", async () => {
    const { preview } = setup();
    const parts = [{ name: "Cylinder", quantity: 1, costCents: 4001, paidBy: "tech" }];

    const response = await preview(JOB, body({ amountCents: 3000, parts }));

    expect(response.status).toBe(200);
    expect(await previewOf(response)).toMatchObject({
      partsCents: 4001,
      techPartsCents: 4001,
      techCutCents: -350,
      techShareCents: 3651,
      businessShareCents: -651,
      balanceChangeCents: 651,
    });
  });

  it("Given the same amount, parts, method and paid to, and a tax rate, when the preview is asked and then the job is closed, then the preview's tax, shares and balance change equal the close's money", async () => {
    const { preview, close } = setup();
    const same = body({
      amountCents: 18573,
      taxBasisPoints: 825,
      parts: [
        { name: "Cylinder", quantity: 1, costCents: 2599, paidBy: "tech" },
        { name: "Screws", quantity: 3, costCents: 700, paidBy: "business" },
      ],
      paymentMethod: "zelle",
      paidTo: "business",
    });

    const before = await previewOf(await preview(JOB, same));
    const closed = (await (await close(JOB, { ...same, result: "done" })).json()) as {
      close: { money: Record<string, unknown> };
    };

    const { money } = closed.close;
    expect(before).toMatchObject({
      amountCents: money.amountCents,
      taxCents: money.taxCents,
      totalCents: money.totalCents,
      partsCents: money.partsCents,
      paidTo: money.paidTo,
      techPercent: money.techPercent,
      techShareCents: money.techShareCents,
      businessShareCents: money.businessShareCents,
      balanceChangeCents: money.balanceChangeCents,
    });
  });

  it("Given a preview, when it is answered, then nothing is written: no ledger move, the job is still arrived, no idempotency key and no audit row", async () => {
    const { preview, db } = setup();

    const response = await preview(JOB, body());

    expect(response.status).toBe(200);
    expect(
      db.calls.map((call) => call.text).filter((text) => !text.includes("close_preview_view")),
    ).toEqual([]);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB]);
  });

  it.each([
    ["amountCents", { amountCents: 10.5 }],
    ["amountCents", { amountCents: -1 }],
    ["amountCents", { amountCents: 10_000_001 }],
    [
      "parts.0.quantity",
      { parts: [{ name: "Cylinder", quantity: 0, costCents: 1, paidBy: "tech" }] },
    ],
    [
      "parts.0.costCents",
      { parts: [{ name: "Cylinder", quantity: 1, costCents: -1, paidBy: "tech" }] },
    ],
    [
      "parts",
      {
        parts: Array.from({ length: 51 }, () => ({
          name: "Screw",
          quantity: 1,
          costCents: 10,
          paidBy: "tech",
        })),
      },
    ],
    ["paymentMethod", { paymentMethod: "bitcoin" }],
  ])(
    "Given a bad amount (not whole cents, below zero, above the close limit), a part line out of range, more than 50 lines, or an unknown method, when posted, then the answer is 400 (%s)",
    async (path, change) => {
      const { preview, db } = setup();

      const response = await preview(JOB, body(change));

      expect(response.status).toBe(400);
      const error = await errorOf(response);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((d) => d.path)).toContain(path);
      expect(db.calls).toHaveLength(0);
    },
  );

  it("Given a job that is not arrived (new, offered, accepted, on the way, done, canceled), when the preview is asked, then the answer is 409 `illegal_status_change`", async () => {
    const { preview } = setup();

    const responses = await Promise.all(NOT_ARRIVED.map((job) => preview(job, body())));

    expect(responses.map((r) => r.status)).toEqual([409, 409, 409, 409, 409, 409]);
    const codes = await Promise.all(responses.map(async (r) => (await errorOf(r)).code));
    expect(new Set(codes)).toEqual(new Set(["illegal_status_change"]));
  });
});

describe("POST /v1/jobs/{jobId}/close-preview permissions", () => {
  it("Given a tech, when they ask for the preview of another tech's job, a job of another business, or a deleted job, then the answer is 404", async () => {
    const { preview, db } = setup();

    const dans = await preview(DANS_JOB, body());
    const outside = await preview(JOB, body({ businessId: OTHER_BUSINESS }));
    const deleted = await preview(DELETED_JOB, body());

    expect([dans.status, outside.status, deleted.status]).toEqual([404, 404, 404]);
    expect((await errorOf(dans)).code).toBe("not_found");
    // The database decides another tech's and a deleted job, so the route must have asked it.
    expect(db.calls.map((call) => call.params[1])).toEqual([DANS_JOB, DELETED_JOB]);
  });

  it("Given a caller in business B, when they ask with business B for a job of business A, or for an unknown job, then the database answers not found and the route 404", async () => {
    const { preview, db } = setup();

    const crossed = await preview(JOB, body({ businessId: OTHER_BUSINESS }), "bob");
    const unknown = await preview(UNKNOWN_JOB, body());

    expect([crossed.status, unknown.status]).toEqual([404, 404]);
    expect((await errorOf(crossed)).code).toBe("not_found");
    expect((await errorOf(unknown)).code).toBe("not_found");
    // Bob is in business B, so the route asked the database with B, and it found no such job.
    expect(db.calls.map((call) => [call.userId, call.params[0], call.params[1]])).toEqual([
      [BOB, OTHER_BUSINESS, JOB],
      [ANN, BUSINESS, UNKNOWN_JOB],
    ]);
  });

  it("Given the owner and a tech's arrived job, when the owner asks for the preview, then it uses that tech's percent", async () => {
    const { preview, db } = setup();

    const response = await preview(OWNER_SEES_JOB, body(), "olive");

    expect(response.status).toBe(200);
    expect(await previewOf(response)).toMatchObject({ techPercent: 30, techCutCents: 4800 });
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("Given an owner's own job with cash to them and a part they paid, when they ask, then all is the business's and no balance moves", async () => {
    const { preview } = setup();
    const cash = { ...body(), paymentMethod: "cash", paidTo: "tech" };

    const shown = await previewOf(await preview(OWNERS_OWN_JOB, cash, "olive"));

    expect(shown).toMatchObject({
      paidTo: "business",
      techPercent: 0,
      techPartsCents: 0,
      techCutCents: 0,
      techShareCents: 0,
      businessShareCents: cash.amountCents,
      balanceChangeCents: 0,
    });
  });

  it("Given a caller without `job.close`, or a disabled tech, when they ask, then the answer is 403", async () => {
    const { preview } = setup();

    const helper = await preview(JOB, body(), "helper");
    const disabled = await preview(EVES_JOB, body(), "eve");

    expect([helper.status, disabled.status]).toEqual([403, 403]);
    expect((await errorOf(helper)).code).toBe("permission_denied");
    expect((await errorOf(disabled)).code).toBe("permission_denied");
  });
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298): ledger.close_preview_view and
// jobs.close_view also answer job_type_percent.
describe("POST /v1/jobs/{jobId}/close-preview with a job type percent", () => {
  it("Given an open job of a type with 40%, when the close preview is asked, then it splits at 40", async () => {
    const { preview } = setup();

    const response = await preview(TYPE_JOB, body({ parts: [] }));

    expect(response.status).toBe(200);
    expect(await previewOf(response)).toMatchObject({
      techPercent: 40,
      techShareCents: 8000,
      businessShareCents: 12000,
    });
  });
});

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535)
describe("POST /v1/jobs/{jobId}/close-preview for the tech the owner saw", () => {
  it("Given the job is another tech's now, when Olive asks for the preview with the old tech's id, then the answer is 409 `job_tech_changed`", async () => {
    const { preview } = setup();

    const response = await preview(JOB, body({ techId: EVE }), "olive");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("job_tech_changed");
  });
});
