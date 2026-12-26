import type { Cents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import type { CloseRequest, CloseWrite } from "../../application/ports";
import { createJobCloseRepo } from "./job-close.repo";

const quiet = { warn: () => undefined };

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";

const savedJob = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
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
  created_at: "2026-12-14T03:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
};

const savedClose = {
  result: "done",
  closed_at: "2026-12-14T04:00:00.5+00:00",
  closed_by: ANN,
  cancel_reason: null,
  money: {
    amount_cents: 20000,
    parts: [{ name: "Cylinder", quantity: 1, cost_cents: 4000, paid_by: "tech" }],
    parts_cents: 4000,
    payment_method: "cash",
    paid_to: "tech",
    tech_percent: 35,
    tech_share_cents: 9600,
    tax_basis_points: null,
    tax_cents: 0,
    tech_shares_tax: false,
    business_share_cents: 10400,
    balance_change_cents: -10400,
  },
};

const mappedClose = {
  result: "done",
  closedAt: "2026-12-14T04:00:00.500Z",
  closedBy: ANN,
  cancelReason: null,
  money: {
    amountCents: 20000,
    taxBasisPoints: null,
    taxCents: 0,
    totalCents: 20000,
    parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
    partsCents: 4000,
    paymentMethod: "cash",
    paidTo: "tech",
    techPercent: 35,
    techShareCents: 9600,
    businessShareCents: 10400,
    balanceChangeCents: -10400,
  },
};

const request: CloseRequest = {
  businessId: BUSINESS,
  jobId: JOB,
  result: "done",
  key: KEY,
  requestHash: "a".repeat(64),
};

const write: CloseWrite = {
  result: "done",
  money: {
    amountCents: 20000 as Cents,
    parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
    paymentMethod: "cash",
    paidTo: "tech",
    techPercent: 35,
    techShareCents: 9600 as Cents,
    businessShareCents: 10400 as Cents,
    balanceChangeCents: -10400 as Cents,
    taxBasisPoints: null,
    taxCents: 0 as Cents,
    techSharesTax: false,
  },
};

/** Answers each function the repo calls; `view` and `closed` are the close functions' answers,
 * `again` the fresh read of a repeat. */
function setup(answers: { claim?: unknown; view?: unknown; closed?: unknown; again?: unknown }) {
  return createFakeDb((text) => {
    if (text.includes("claim_idempotency_key"))
      return [{ claim: answers.claim ?? { outcome: "new" } }];
    if (text.includes("close_view")) return [{ answer: answers.view }];
    if (text.includes("close_job")) return [{ answer: answers.closed }];
    if (text.includes("closed_job")) return [{ answer: answers.again }];
    return [{}];
  });
}

describe("job close repo", () => {
  it("given a new key and an arrived job, when it closes, then it claims the key, reads, closes with snake case money, saves the answer and maps it", async () => {
    const db = setup({
      view: {
        outcome: "ready",
        tech_id: ANN,
        tech_percent: 35,
        business_percent: 40,
        job_percent: null,
        job_type_percent: null,
        tech_owns: false,
        tax_basis_points: null,
        tech_shares_tax: false,
      },
      closed: { outcome: "closed", job: savedJob, close: savedClose },
    });
    const views: unknown[] = [];
    const answer = await createJobCloseRepo(db, quiet).close(ANN, request, (view) => {
      views.push(view);
      return write;
    });

    expect(views).toEqual([
      {
        techId: ANN,
        techPercent: 35,
        businessPercent: 40,
        jobPercent: null,
        jobTypePercent: null,
        techOwns: false,
        jobTaxBasisPoints: null,
        techSharesTax: false,
      },
    ]);
    expect(db.calls.map((call) => call.text.match(/(\w+\.\w+)\(/)?.[1])).toEqual([
      "platform.claim_idempotency_key",
      "jobs.close_view",
      "jobs.close_job",
      "platform.save_idempotency_answer",
    ]);
    expect(db.calls.every((call) => call.userId === ANN)).toBe(true);
    expect(db.calls[1]?.params).toEqual([BUSINESS, JOB, "done"]);
    expect(db.calls[2]?.text).toContain("$4::text::jsonb");
    expect(db.calls[2]?.params.slice(0, 3)).toEqual([BUSINESS, JOB, "done"]);
    expect(JSON.parse(String(db.calls[2]?.params[3]))).toEqual({
      amount_cents: 20000,
      parts: [{ name: "Cylinder", quantity: 1, cost_cents: 4000, paid_by: "tech" }],
      payment_method: "cash",
      paid_to: "tech",
      tech_percent: 35,
      tech_share_cents: 9600,
      tax_basis_points: null,
      tax_cents: null,
      tech_shares_tax: false,
      business_share_cents: 10400,
      balance_change_cents: -10400,
    });
    expect(db.calls[2]?.params[4]).toBeNull();
    expect(answer).toMatchObject({ outcome: "closed", answer: { close: mappedClose } });
    expect(JSON.parse(String(db.calls[3]?.params[2]))).toEqual(
      (answer as { answer: unknown }).answer,
    );
  });

  it("given a customer canceled close, when it closes, then money is null and the reason is sent", async () => {
    const db = setup({
      view: {
        outcome: "ready",
        tech_id: ANN,
        tech_percent: null,
        business_percent: null,
        job_percent: null,
        job_type_percent: null,
        tech_owns: false,
        tax_basis_points: null,
        tech_shares_tax: false,
      },
      closed: {
        outcome: "closed",
        job: { ...savedJob, status: "canceled" },
        close: {
          ...savedClose,
          result: "customer_canceled",
          cancel_reason: "No one home",
          money: null,
        },
      },
    });
    const answer = await createJobCloseRepo(db, quiet).close(
      ANN,
      { ...request, result: "customer_canceled" },
      () => ({ result: "customer_canceled", cancelReason: "No one home" }),
    );

    expect(db.calls[2]?.params).toEqual([BUSINESS, JOB, "customer_canceled", null, "No one home"]);
    expect(answer).toMatchObject({
      outcome: "closed",
      answer: { close: { result: "customer_canceled", money: null } },
    });
  });

  // Spec: agent-os/specs/2026-12-22-2106-repeat-write-rights (B407) replaced "the first answer
  // comes back without reading the job".
  it("given a key answered before, when it comes again, then the job is read again as the caller and that read is the answer, not the stored one", async () => {
    const stored = { job: { ...jobCamel(), address: "Old address" }, close: mappedClose };
    const db = setup({
      claim: { outcome: "repeat", answer: stored },
      again: { outcome: "found", job: savedJob, close: savedClose },
    });
    let decided = false;

    const answer = await createJobCloseRepo(db, quiet).close(ANN, request, () => {
      decided = true;
      return write;
    });

    expect(answer).toEqual({ outcome: "repeat", answer: { job: jobCamel(), close: mappedClose } });
    expect(decided).toBe(false);
    expect(db.calls.map((call) => call.text.match(/(\w+\.\w+)\(/)?.[1])).toEqual([
      "platform.claim_idempotency_key",
      "jobs.closed_job",
    ]);
    expect(db.calls[1]).toMatchObject({ userId: ANN, params: [BUSINESS, JOB] });
  });

  it.each([
    ["the key is reused", { claim: { outcome: "reused" } }, "reused"],
    ["the job is not found", { view: { outcome: "not_found" } }, "not_found"],
    ["the job can't close", { view: { outcome: "illegal" } }, "illegal"],
    [
      "the key is repeated by someone who may not see the job now",
      {
        claim: { outcome: "repeat", answer: { job: jobCamel(), close: mappedClose } },
        again: { outcome: "not_found" },
      },
      "not_found",
    ],
  ])(
    "given %s, when it closes, then nothing is saved and the outcome says why",
    async (_case, answers, outcome) => {
      const db = setup(answers);
      let decided = false;
      const answer = await createJobCloseRepo(db, quiet).close(ANN, request, () => {
        decided = true;
        return write;
      });

      expect(answer).toEqual({ outcome });
      expect(decided).toBe(false);
      expect(db.calls.some((call) => call.text.includes("save_idempotency_answer"))).toBe(false);
    },
  );
});

function jobCamel() {
  return {
    id: JOB,
    number: 1042,
    businessId: BUSINESS,
    customerId: savedJob.customer_id,
    jobTypeId: savedJob.job_type_id,
    status: "done",
    techId: ANN,
    address: "1 Main St",
    scheduledAt: null,
    urgent: false,
    quotedPriceCents: null,
    taxBasisPoints: null,
    leadSource: null,
    notes: null,
    customFields: {},
    createdAt: "2026-12-14T03:00:00.123Z",
    stuck: false,
    durationMinutes: 60,
  };
}

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298): jobs.close_view also answers
// job_type_percent, the percent of the newest version of the job's type.
describe("job close repo with a job type percent", () => {
  it("Given an open job of a type with 40%, when it closes, then the view the close splits with has jobTypePercent 40", async () => {
    const db = setup({
      view: {
        outcome: "ready",
        tech_id: ANN,
        tech_percent: 30,
        business_percent: 35,
        job_percent: null,
        job_type_percent: 40,
        tech_owns: false,
        tax_basis_points: null,
        tech_shares_tax: false,
      },
      closed: { outcome: "closed", job: savedJob, close: savedClose },
    });
    const views: unknown[] = [];

    await createJobCloseRepo(db, quiet).close(ANN, request, (view) => {
      views.push(view);
      return write;
    });

    expect(views).toEqual([
      {
        techId: ANN,
        techPercent: 30,
        businessPercent: 35,
        jobPercent: null,
        jobTypePercent: 40,
        techOwns: false,
        jobTaxBasisPoints: null,
        techSharesTax: false,
      },
    ]);
  });
});
