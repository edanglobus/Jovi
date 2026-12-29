// HTTP side of invoices (B335, light F16). Who may close (price) a job may bill it: the token
// says job.close here, the database checks it and the own-job rule live. Undoing a paid mark, and
// canceling an invoice or deleting a draft, also need job.change_amount_after_close.
// Specs: agent-os/specs/2026-12-22-1802-invoice-api, 2026-12-22-2107-invoice-pdf-email,
// 2026-12-23-0002-undo-invoice-paid, 2026-12-24-0600-invoice-seen-version,
// 2026-12-26-1400-cancel-invoice
import {
  cancelInvoice,
  createInvoice,
  editInvoice,
  getInvoice,
  getInvoicePdf,
  getJobInvoice,
  type Invoice,
  payInvoice,
  type Result,
  resendInvoice,
  reviseInvoice,
  sendInvoice,
  undoInvoicePaid,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import {
  type AppEnv,
  accessTokenOf,
  assertCan,
  mountRoute,
  storageLinkError,
} from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { pdfLink } from "../../application/pdf-link";
import type { InvoiceRefusal, InvoicesRepo } from "../../application/ports";

const unprocessable = (code: string, message: string) =>
  new AppError({ kind: "unprocessable", code, message });

const refusals: Record<InvoiceRefusal, () => AppError> = {
  not_found: () => notFound("not_found", "Not found"),
  job_canceled: () => conflict("job_canceled", "The job is canceled: there is nothing to bill"),
  invoice_exists: () =>
    conflict("invoice_exists", "This job already has an invoice. Open it instead"),
  invoice_frozen: () =>
    conflict("invoice_frozen", "Once sent, this invoice can't be changed. Make a new version"),
  invoice_paid: () => conflict("invoice_paid", "This invoice is paid already"),
  job_not_paid: () =>
    conflict(
      "job_not_paid",
      "The job is not paid yet. Mark the job as paid, and the invoice follows",
    ),
  invoice_canceled: () => conflict("invoice_canceled", "This invoice was canceled. Make a new one"),
  invoice_changed: () =>
    conflict("invoice_changed", "The invoice changed. Read it again, then try again"),
  invoice_draft: () => conflict("invoice_draft", "This invoice is still a draft"),
  invoice_replaced: () => conflict("invoice_replaced", "A newer version was sent. Use that one"),
  invoice_not_paid: () => conflict("invoice_not_paid", "This invoice is not marked paid"),
  sent_as_paid: () =>
    conflict("sent_as_paid", "This invoice was sent as paid. Make a new version to send it"),
  not_newest: () => conflict("not_newest", "A newer version exists. Use that one"),
  pdf_not_ready: () =>
    conflict("pdf_not_ready", "The PDF is still being made. Try again in a moment"),
  idempotency_key_reused: () =>
    conflict(
      "idempotency_key_reused",
      "This Idempotency-Key was used for another request. Make a new key for each action",
    ),
  total_too_large: () =>
    unprocessable("total_too_large", "The total with tax is above the highest job price"),
  no_lines: () => unprocessable("no_lines", "Add a line before sending"),
  no_customer_email: () =>
    unprocessable("no_customer_email", "Add the customer's email before sending"),
  no_business_address: () =>
    unprocessable("no_business_address", "Add the business's address before sending"),
};

async function answer<T extends Invoice | null>(result: Promise<Result<T, InvoiceRefusal>>) {
  const done = await result;
  if (done.ok) return { invoice: done.value };
  throw refusals[done.error]();
}

export interface InvoiceRouteDeps {
  invoices: InvoicesRepo;
  pdfLink: ReturnType<typeof pdfLink>;
}

export function mountInvoiceRoutes(
  app: Hono<AppEnv>,
  { invoices, pdfLink }: InvoiceRouteDeps,
): void {
  mountRoute(app, createInvoice, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.close");
    const once = { key, requestHash: requestHash(createInvoice.id, { params, body }) };
    return answer(invoices.create(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, getJobInvoice, ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.close");
    return answer(invoices.forJob(caller.userId, { ...query, ...params }));
  });

  mountRoute(app, getInvoice, ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.close");
    return answer(invoices.byId(caller.userId, { ...query, ...params }));
  });

  mountRoute(app, editInvoice, ({ caller, params, body }) => {
    assertCan(caller, body.businessId, "job.close");
    return answer(invoices.edit(caller.userId, { ...body, ...params }));
  });

  mountRoute(app, sendInvoice, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.close");
    const once = { key, requestHash: requestHash(sendInvoice.id, { params, body }) };
    return answer(invoices.send(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, reviseInvoice, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.close");
    const once = { key, requestHash: requestHash(reviseInvoice.id, { params, body }) };
    return answer(invoices.revise(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, payInvoice, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.close");
    const once = { key, requestHash: requestHash(payInvoice.id, { params, body }) };
    return answer(invoices.pay(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, undoInvoicePaid, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.change_amount_after_close");
    const once = { key, requestHash: requestHash(undoInvoicePaid.id, { params, body }) };
    return answer(invoices.undoPaid(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, cancelInvoice, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.change_amount_after_close");
    const once = { key, requestHash: requestHash(cancelInvoice.id, { params, body }) };
    return answer(invoices.cancel(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, resendInvoice, ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.close");
    const once = { key, requestHash: requestHash(resendInvoice.id, { params, body }) };
    return answer(invoices.resend(caller.userId, { ...body, ...params }, once));
  });

  mountRoute(app, getInvoicePdf, async ({ caller, params, query, c }) => {
    assertCan(caller, query.businessId, "job.close");
    const link = await pdfLink(caller.userId, accessTokenOf(caller), { ...query, ...params });
    if (link.ok) return link.value;
    if ("storage" in link) throw storageLinkError(c, link.storage);
    throw refusals[link.error]();
  });
}
