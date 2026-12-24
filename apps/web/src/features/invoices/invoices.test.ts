// Spec: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336 part 1), "Which actions".
// The form and new versions: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), "Which actions".
// Assumed: invoiceActions(invoice, { jobCanceled, canUndo, hasNewer, hasPaid }) gives a list of
// "save" | "send" | "pdf" | "resend" | "revise" | "pay" | "undo". `hasNewer`: a newer draft is known;
// `hasPaid`: another version is paid.
import type { Invoice } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { invoiceActions } from "./invoices";

type Shown = Pick<Invoice, "status" | "wentOutPaid" | "sentTo" | "billTo">;
const shown = (status: Invoice["status"], parts: Partial<Shown> = {}): Shown => ({
  status,
  wentOutPaid: false,
  sentTo: status === "draft" ? null : "sarah.miller@example.com",
  billTo: { name: "Sarah Miller", address: "77 Billing Rd, Austin, TX 78701" },
  ...parts,
});
const ERASED = { sentTo: null, billTo: null };
const WENT_OUT_PAID = { wentOutPaid: true };

const asked = (
  invoice: Shown,
  { jobCanceled = false, canUndo = true, hasNewer = false, hasPaid = false } = {},
): string[] => [...invoiceActions(invoice, { jobCanceled, canUndo, hasNewer, hasPaid })].sort();

describe("invoiceActions", () => {
  it("Given each row of shape.md's table, when `invoiceActions` is asked, then it gives that row's actions", () => {
    expect(asked(shown("draft"))).toEqual(["save", "send"]);
    expect(asked(shown("sent"))).toEqual(["pay", "pdf", "resend", "revise"]);
    expect(asked(shown("sent"), { hasNewer: true })).toEqual(["pay", "pdf", "resend"]);
    expect(asked(shown("sent", WENT_OUT_PAID))).toEqual(["pay", "pdf", "revise"]);
    expect(asked(shown("sent", WENT_OUT_PAID), { hasNewer: true })).toEqual(["pay", "pdf"]);
    expect(asked(shown("paid"))).toEqual(["pdf", "resend", "undo"]);
    expect(asked(shown("paid"), { canUndo: false })).toEqual(["pdf", "resend"]);
    expect(asked(shown("replaced"))).toEqual(["pdf"]);
    expect(asked(shown("sent", ERASED))).toEqual(["pay"]);
    expect(asked(shown("sent", { ...ERASED, ...WENT_OUT_PAID }))).toEqual(["pay"]);
    expect(asked(shown("paid", ERASED))).toEqual(["undo"]);
    expect(asked(shown("paid", ERASED), { canUndo: false })).toEqual([]);
    expect(asked(shown("replaced", ERASED))).toEqual([]);
    // A canceled job: nothing new to bill, the rest stays.
    const jobCanceled = true;
    expect(asked(shown("sent"), { jobCanceled })).toEqual(["pay", "pdf", "resend"]);
    expect(asked(shown("sent", WENT_OUT_PAID), { jobCanceled })).toEqual(["pay", "pdf"]);
    expect(asked(shown("paid"), { jobCanceled })).toEqual(["pdf", "resend", "undo"]);
  });

  it("Given a canceled job, an erased customer or another version that is paid, when `invoiceActions` is asked about a draft, then it gives none", () => {
    expect(asked(shown("draft"), { jobCanceled: true })).toEqual([]);
    expect(asked(shown("draft", ERASED))).toEqual([]);
    expect(asked(shown("draft"), { hasPaid: true })).toEqual([]);
  });
});
