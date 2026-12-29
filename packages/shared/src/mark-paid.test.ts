// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
import { describe, expect, it } from "vitest";
import { pickMethod } from "./close-job";
import {
  isPaidElsewhere,
  markPaidShown,
  missingForPaid,
  paidBody,
  paidTotal,
  startPaid,
} from "./mark-paid";

const ANN = "0193b6a0-7c00-7000-8000-000000000001";
const BUSINESS = "0193b6a0-7c00-7000-8000-0000000000b1";
const owed = { amountCents: 20000, taxBasisPoints: 825, taxCents: 1650, totalCents: 21650 };
const job = { status: "done" as const, notPaid: owed, techId: ANN };

describe("Given a job closed as not paid", () => {
  it("when it closed with a price, then the price is filled in and only how they paid is missing", () => {
    const draft = startPaid(owed);
    expect(draft.amount).toBe("200.00");
    expect(missingForPaid(draft)).toBe("how");
    expect(paidBody(BUSINESS, draft, { who: true })).toBeNull();
    expect(paidTotal(draft, owed)).toBe(21650);
  });

  it("when it closed with no price, then both are missing and nothing can be sent", () => {
    const draft = startPaid({ amountCents: null });
    expect(missingForPaid(draft)).toBe("priceAndHow");
    expect(paidBody(BUSINESS, pickMethod(draft, "cash"), { who: true })).toBeNull();
    expect(paidTotal(draft, owed)).toBeNull();
  });

  it("when all is said, then the body has the price before tax, and who has the money", () => {
    const cash = pickMethod(startPaid(owed), "cash");
    expect(paidBody(BUSINESS, cash, { who: true })).toEqual({
      businessId: BUSINESS,
      amountCents: 20000,
      paymentMethod: "cash",
      paidTo: "tech",
    });
  });

  it("when the price is too high or can't be read, then nothing can be sent", () => {
    const cash = pickMethod(startPaid(owed), "cash");
    for (const amount of ["12,50", "100000000", "abc"])
      expect(paidBody(BUSINESS, { ...cash, amount }, { who: true })).toBeNull();
  });
});

describe("Given Mark paid", () => {
  it("when it is their own job or they see every job, then it shows, and to nobody else", () => {
    expect(markPaidShown(job, ["job.close"], ANN)).toBe(true);
    expect(markPaidShown(job, ["job.close"], "someone else")).toBe(false);
    expect(markPaidShown(job, ["job.close", "job.view_all"], null)).toBe(true);
    expect(markPaidShown(job, ["job.view_all"], ANN)).toBe(false);
    expect(markPaidShown({ ...job, notPaid: null }, ["job.close"], ANN)).toBe(false);
    expect(markPaidShown(null, ["job.close"], ANN)).toBe(false);
  });

  it("when somebody else paid it first, then there is nothing more to press", () => {
    expect(isPaidElsewhere("illegal_status_change")).toBe(true);
    expect(isPaidElsewhere("not_found")).toBe(true);
    expect(isPaidElsewhere("service_unavailable")).toBe(false);
    expect(isPaidElsewhere(null)).toBe(false);
  });
});
