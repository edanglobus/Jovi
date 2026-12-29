import { paymentMethods, paymentMethodWords } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { jobsSheet } from "./export-jobs";
import type { ExportedJob } from "./ports";

// Only what the Jobs sheet reads.
const jobPaidBy = (paymentMethod: (typeof paymentMethods)[number]) =>
  ({
    businessId: "business-1",
    start: "2026-12-22T12:00:00Z",
    jobType: { name: "Lockout" },
    customerName: null,
    address: null,
    techId: null,
    status: "done",
    paymentMethod,
    amountCents: 100,
    taxCents: 0,
  }) as unknown as ExportedJob;

describe("jobs export payment column", () => {
  it("given a job paid by each method, when jobs are exported, then the payment column has that method's shared word", () => {
    const jobs = paymentMethods.map(jobPaidBy);

    const sheet = jobsSheet(jobs, new Map(), null);

    const column = sheet.columns.indexOf("Payment");
    expect(sheet.rows.map((row) => row[column])).toEqual(
      paymentMethods.map((method) => paymentMethodWords[method]),
    );
  });
});

// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
describe("jobs export of an imported job", () => {
  it("Given a job from an owner's file, when exported, then it has its day with no time, and the tech's name of the file", () => {
    const imported = {
      ...jobPaidBy("cash"),
      start: "2023-03-01T17:00:00.000Z",
      techId: null,
      techName: "Mike Old",
      paymentMethod: null,
      imported: true,
    };

    const [row] = jobsSheet([imported], new Map(), null).rows;

    expect([row?.[0], row?.[4], row?.[6]]).toEqual(["2023-03-01", "Mike Old", null]);
  });
});

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
describe("jobs export of a job closed as not paid", () => {
  it("Given a job closed as not paid with a price, when exported, then its payment says Not paid and it has no amount", () => {
    const notPaid = { amountCents: 20_000, taxBasisPoints: 0, taxCents: 0, totalCents: 20_000 };
    const job = { ...jobPaidBy("cash"), paymentMethod: null, amountCents: null, notPaid };

    const [row] = jobsSheet([job], new Map(), null).rows;

    expect([row?.[5], row?.[6], row?.[7]]).toEqual(["Done", "Not paid", null]);
  });
});
