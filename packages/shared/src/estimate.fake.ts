// Test support (B485): the design's estimate E-1007, a draft with a total of $469.81.
import type { Estimate } from "./contract/estimates";

let made = 500;

export function estimateOf(parts: Partial<Estimate> = {}): Estimate {
  made += 1;
  const isSent = parts.status !== undefined && parts.status !== "draft";
  return {
    id: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    businessId: "0193b6a0-7c00-7000-8000-00000000000a",
    jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
    number: 1007,
    version: 1,
    previousVersionId: null,
    status: "draft",
    lines: [
      { text: "Rekey cylinder", quantity: 2, unitCents: 4500, totalCents: 9000 },
      { text: "Smart lock", quantity: 1, unitCents: 24_900, totalCents: 24_900 },
      { text: "Install labor", quantity: 1, unitCents: 9500, totalCents: 9500 },
    ],
    subtotalCents: 43_400,
    taxBasisPoints: 825,
    taxCents: 3581,
    totalCents: 46_981,
    validDays: 30,
    note: "Old locks taken away.",
    createdAt: "2026-12-22T18:00:00.000Z",
    updatedAt: "2026-12-22T18:00:00.000Z",
    sentAt: isSent ? "2026-12-23T03:00:00.000Z" : null,
    validUntil: isSent ? "2027-01-22T03:00:00.000Z" : null,
    emailFailedAt: null,
    emailWaitsUntil: null,
    emailChanged: false,
    decidedAt: null,
    decidedHow: null,
    decidedBy: null,
    ...parts,
  };
}
