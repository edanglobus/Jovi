// HTTP side of invoices (B335, light F16). Who may close (price) a job may bill it: the token
// says job.close here, the database checks it and the own-job rule live.
// Specs: agent-os/specs/2026-12-22-1802-invoice-api, 2026-12-22-2107-invoice-pdf-email
import {
  createInvoice,
  editInvoice,
  getInvoice,
  getInvoicePdf,
  getJobInvoice,
  payInvoice,
  resendInvoice,
  reviseInvoice,
  sendInvoice,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound, rateLimited } from "../../../../platform/errors";
import {
  type AppEnv,
  accessTokenOf,
  assertCan,
  mountRoute,
  storageLinkError,
} from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import type { pdfLink } from "../../application/pdf-link";
import type { InvoiceRefusal, InvoiceResult, InvoicesRepo } from "../../application/ports";

const unprocessable = (code: string, message: string) =>
  new AppError({ kind: "unprocessable", code, message });

/** B410: each resend emails the customer, so one person can't flood an inbox. Repeats count too. */
const RESENDS_PER_INVOICE = 5;
const RESENDS_PER_USER = 30;
const RESEND_WINDOW_MS = 60 * 60 * 1000;

const refusals: Record<InvoiceRefusal, () => AppError> = {
  not_found: () => notFound("not_found", "Not found"),
  job_canceled: () => conflict("job_canceled", "The job is canceled: there is nothing to bill"),
  invoice_exists: () =>
    conflict("invoice_exists", "This job already has an invoice. Open it instead"),
  invoice_frozen: () =>
    conflict("invoice_frozen", "Once sent, this invoice can't be changed. Make a new version"),
  invoice_paid: () => conflict("invoice_paid", "This invoice is paid already"),
  invoice_draft: () => conflict("invoice_draft", "This invoice is still a draft"),
  invoice_replaced: () => conflict("invoice_replaced", "A newer version was sent. Use that one"),
  not_newest: () => conflict("not_newest", "A newer version exists: revise that one"),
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

async function answer(result: InvoiceResult) {
  const done = await result;
  if (done.ok) return { invoice: done.value };
  throw refusals[done.error]();
}

export interface InvoiceRouteDeps {
  invoices: InvoicesRepo;
  pdfLink: ReturnType<typeof pdfLink>;
  rateLimits: RateLimits;
}

export function mountInvoiceRoutes(
  app: Hono<AppEnv>,
  { invoices, pdfLink, rateLimits }: InvoiceRouteDeps,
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

  mountRoute(app, resendInvoice, async ({ caller, params, body, idempotencyKey: key }) => {
    assertCan(caller, body.businessId, "job.close");
    const windowMs = RESEND_WINDOW_MS;
    const full = await rateLimits.take([
      {
        name: "invoice_resend_per_invoice",
        key: `${caller.userId}:${params.invoiceId}`,
        limit: RESENDS_PER_INVOICE,
        windowMs,
      },
      { name: "invoice_resend_per_user", key: caller.userId, limit: RESENDS_PER_USER, windowMs },
    ]);
    if (full) throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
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
