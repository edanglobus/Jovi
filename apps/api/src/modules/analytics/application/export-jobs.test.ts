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

    const sheet = jobsSheet(jobs, new Map(), false);

    const column = sheet.columns.indexOf("Payment");
    expect(sheet.rows.map((row) => row[column])).toEqual(
      paymentMethods.map((method) => paymentMethodWords[method]),
    );
  });
});
