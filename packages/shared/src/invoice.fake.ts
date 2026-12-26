// Test support (B563): the design's invoice 1042, sent and unpaid, with a total of $469.81.
import type { Invoice } from "./contract/invoices";
import { estimateOf } from "./estimate.fake";

let made = 700;

export function invoiceOf(parts: Partial<Invoice> = {}): Invoice {
  made += 1;
  const status = parts.status ?? "sent";
  const isDraft = status === "draft";
  const { businessId, jobId, lines, subtotalCents, taxBasisPoints, taxCents, totalCents } =
    estimateOf();
  return {
    id: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    businessId,
    jobId,
    number: 1042,
    version: 1,
    previousVersionId: null,
    status,
    estimateNumber: null,
    from: { name: "Bright Home Services", phone: "+15125550100", address: null },
    billTo: { name: "Sarah Miller", address: "12 Oak St" },
    sentTo: isDraft ? null : "sarah.miller@example.com",
    lines,
    subtotalCents,
    taxBasisPoints,
    taxCents,
    totalCents,
    note: "Thank you.",
    createdAt: "2026-12-22T18:00:00.000Z",
    updatedAt: "2026-12-22T18:00:00.000Z",
    sentAt: isDraft ? null : "2026-12-23T03:00:00.000Z",
    emailFailedAt: null,
    emailWaitsUntil: null,
    paidAt: status === "paid" ? "2026-12-23T03:00:00.000Z" : null,
    paymentMethod: status === "paid" ? "cash" : null,
    wentOutPaid: false,
    ...parts,
  };
}
