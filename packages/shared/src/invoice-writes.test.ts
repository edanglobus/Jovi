// Spec: agent-os/specs/2026-12-26-0430-phone-invoices, "Shared rules" (B563): a save over someone else's, and
// one whose answer got lost.
import { expect, it, vi } from "vitest";
import { ApiFailure, type Invoice, type PricedFormBody, saveInvoiceOver } from "./index";
import { invoiceOf } from "./invoice.fake";

const draft = invoiceOf({ status: "draft" });
const body: PricedFormBody = {
  lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 5000 }],
  taxBasisPoints: 825,
  note: "New note",
};
const LATER = "2026-12-22T19:00:00.000Z";
const theirs: Invoice = { ...draft, note: "Their note", updatedAt: LATER };
const landed: Invoice = {
  ...draft,
  ...body,
  lines: body.lines.map((line) => ({ ...line, totalCents: 10_000 })),
  updatedAt: LATER,
};

const saveWith = (now: Invoice, asRead: Invoice | null = null) => {
  const edit = vi.fn(async (): Promise<Invoice> => {
    throw new ApiFailure("invoice_changed");
  });
  const read = vi.fn(async () => now);
  return saveInvoiceOver({ edit, read }, draft, body, asRead).then((saved) => ({
    saved,
    edits: edit.mock.calls.length,
  }));
};

it('Given someone else saved the draft, when `saveInvoiceOver` runs, then it answers "conflict"; given its own save had landed, then the saved draft', async () => {
  expect(await saveWith(theirs)).toEqual({ saved: "conflict", edits: 1 });
  expect(await saveWith(landed)).toEqual({ saved: landed, edits: 1 });
  // What the page read meanwhile already says it: nothing is sent.
  expect(await saveWith(theirs, theirs)).toEqual({ saved: "conflict", edits: 0 });
  expect(await saveWith(landed, landed)).toEqual({ saved: landed, edits: 0 });
});

it("Given a save that fails another way, then it throws and nothing counts as saved", async () => {
  const edit = async (): Promise<Invoice> => {
    throw new ApiFailure("service_unavailable");
  };
  await expect(
    saveInvoiceOver({ edit, read: async () => landed }, draft, body, null),
  ).rejects.toThrow();
});
