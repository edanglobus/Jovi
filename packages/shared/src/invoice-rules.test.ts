// Spec: agent-os/specs/2026-12-26-0430-phone-invoices, "Shared rules" (B563). "Which actions" moved down from the web
// with the rules: agent-os/specs/2026-12-23-1930-web-invoice-screens (B336) and 2026-12-23-2230-web-create-invoice (B562).
// Assumed: invoiceActions(invoice, { jobCanceled, canUndo, hasNewer, hasPaid }) gives a list of
// "save" | "send" | "pdf" | "resend" | "revise" | "pay" | "undo". `hasNewer`: a newer draft is known;
// `hasPaid`: another version is paid.
import { describe, expect, it } from "vitest";
import {
  cancelInvoice,
  createInvoice,
  createInvoiceRefusal,
  editInvoice,
  getInvoicePdf,
  type Invoice,
  invoiceActions,
  invoiceRefusal,
  invoiceSchema,
  isInvoiceCanceled,
  payInvoice,
  resendInvoice,
  reviseInvoice,
  sendInvoice,
  undoInvoicePaid,
  withAnswer,
  withoutVersion,
} from "./index";
import { invoiceOf } from "./invoice.fake";

const codesOf = (routes: readonly { errors: readonly { code: string }[] }[]) => [
  ...new Set(routes.flatMap(({ errors }) => errors.map(({ code }) => code))),
];

describe("refusals", () => {
  it("Given each refusal code of the invoice routes, when `invoiceRefusal` or `createInvoiceRefusal` reads it, then it gives its short name; an unknown code or null gives null", () => {
    const named = Object.fromEntries(
      codesOf([
        editInvoice,
        sendInvoice,
        reviseInvoice,
        payInvoice,
        undoInvoicePaid,
        cancelInvoice,
        resendInvoice,
        getInvoicePdf,
      ]).map((code) => [code, invoiceRefusal(code)]),
    );

    expect(named).toEqual({
      not_found: "notFound",
      job_canceled: "jobCanceled",
      invoice_frozen: "frozen",
      invoice_paid: "paid",
      invoice_canceled: "canceled",
      invoice_changed: "changed",
      invoice_draft: "draft",
      not_newest: "notNewest",
      invoice_replaced: "replaced",
      invoice_not_paid: "notPaid",
      sent_as_paid: "sentAsPaid",
      // These say what to do and change nothing about the invoice.
      job_not_paid: null,
      total_too_large: null,
      no_lines: null,
      no_customer_email: null,
      no_business_address: null,
      rate_limited: null,
      pdf_not_ready: null,
      storage_unavailable: null,
    });
    expect(["permission_denied", "no_business"].map(invoiceRefusal)).toEqual([
      "noAccess",
      "noAccess",
    ]);
    expect(codesOf([createInvoice]).map(createInvoiceRefusal)).toEqual([
      "gone",
      "canceledNow",
      "exists",
      "totalTooHigh",
      "passedJob",
    ]);
    expect(["toString", "internal_error", null].map(invoiceRefusal)).toEqual([null, null, null]);
    expect(["toString", "internal_error", null].map(createInvoiceRefusal)).toEqual([
      null,
      null,
      null,
    ]);
  });
});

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

// Spec: agent-os/specs/2026-12-26-1400-cancel-invoice (B591), "Shared rules".
describe("a canceled invoice", () => {
  const CANCELED_AT = "2026-12-24T15:00:00.000Z";

  it("Given an invoice with status replaced and `canceledAt`, when the apps ask what it is, then it is canceled; missing or null `canceledAt` is not", () => {
    const canceled = invoiceOf({ status: "replaced", canceledAt: CANCELED_AT });
    const replaced = invoiceOf({ status: "replaced", canceledAt: null });
    const older = invoiceOf({ status: "replaced" });

    const answers = [canceled, replaced, older].map(isInvoiceCanceled);

    expect(older).not.toHaveProperty("canceledAt");
    expect(answers).toEqual([true, false, false]);
  });

  it("Given a canceled invoice version 2 on the page, when the answer is a new invoice's version 1 with a higher number, then `withAnswer` makes it the current one", () => {
    const canceled = invoiceOf({
      number: 1042,
      version: 2,
      status: "replaced",
      canceledAt: CANCELED_AT,
    });
    const made = invoiceOf({ number: 1043, version: 1, status: "draft" });

    const held = withAnswer({ current: canceled, others: [] }, made);

    expect(held).toEqual({ current: made, others: [canceled] });
    // The other way round, an answer about the older invoice never takes its place.
    expect(withAnswer({ current: made, others: [] }, canceled)).toEqual({
      current: made,
      others: [canceled],
    });
  });

  it("Given a deleted draft, when it leaves what was held, then the paid version, else the newest of the highest number, is the current one", () => {
    const old = invoiceOf({
      number: 1042,
      version: 2,
      status: "replaced",
      canceledAt: CANCELED_AT,
    });
    const first = invoiceOf({ number: 1043, version: 1 });
    const draft = invoiceOf({ number: 1043, version: 2, status: "draft" });

    const unpaid = withoutVersion({ current: draft, others: [old, first] }, draft.id);
    const paid = { ...first, status: "paid" as const };

    expect(unpaid).toEqual({ current: first, others: [old] });
    expect(withoutVersion({ current: paid, others: [draft, old] }, draft.id).current).toBe(paid);
    expect(withoutVersion({ current: draft, others: [] }, draft.id)).toEqual({
      current: null,
      others: [],
    });
  });

  it("Given any version, when `invoiceActions` is asked for an owner, then it never gives cancel or delete, which the phone can't show yet", () => {
    const known = ["save", "send", "pdf", "resend", "revise", "pay", "undo"];
    const all = (["draft", "sent", "paid", "replaced"] as const).map((status) =>
      invoiceOf({ status }),
    );
    const canceled = invoiceOf({ status: "replaced", canceledAt: CANCELED_AT });

    expect(all.flatMap((one) => asked(one)).filter((one) => !known.includes(one))).toEqual([]);
    expect(asked(canceled)).toEqual(["pdf"]);
  });

  it("Given an answer of an older API with no `canceledAt` and no `canceledInvoices`, when the app reads it, then it works as before", () => {
    const { canceledAt: _at, canceledInvoices: _others, ...older } = invoiceOf();

    const read = invoiceSchema.parse(older);

    expect(read).toEqual(older);
    expect(isInvoiceCanceled(read)).toBe(false);
    expect(asked(read)).toEqual(["pay", "pdf", "resend", "revise"]);
    const second = invoiceOf({ version: 2, status: "draft", previousVersionId: read.id });
    expect(withAnswer({ current: read, others: [] }, second)).toEqual({
      current: second,
      others: [read],
    });
  });
});
