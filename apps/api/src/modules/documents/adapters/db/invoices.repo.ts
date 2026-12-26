// Postgres side of InvoicesRepo: the documents.* invoice functions (migrations 20261222190000,
// 20261223070000, 20261223201000, 20261223212000, 20261223221000, 20261223225000, 20261224001000,
// 20261224160000, 20261226130000 and 20261227180100), with the Idempotency-Key claimed in the write's own transaction.
import {
  centsSchema,
  err,
  type Invoice,
  invoiceSchema,
  invoiceStatuses,
  ok,
  paymentMethods,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { documentEmailLimits } from "../../../../platform/document-email-limits";
import { rateLimited } from "../../../../platform/errors";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import { INVOICES_BUCKET } from "../../application/invoice-file";
import {
  type InvoiceChanges,
  type InvoiceRefusal,
  type InvoiceResult,
  type InvoicesRepo,
  type InvoiceToEmailAnswer,
  invoiceRefusals,
  type OnceRequest,
  type SettledEmail,
} from "../../application/ports";

const invoiceRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    job_id: z.uuid(),
    number: z.int(),
    version: z.int(),
    previous_version_id: z.uuid().nullable(),
    status: z.enum(invoiceStatuses),
    canceled_at: utcTime.nullable(),
    canceled_invoices: z.array(z.object({ id: z.uuid(), number: z.int() })),
    estimate_number: z.int().nullable(),
    from: z.object({
      name: z.string(),
      phone: z.string().nullable(),
      address: z
        .object({
          street: z.string(),
          unit: z.string().nullable(),
          city: z.string(),
          region: z.string(),
          postal_code: z.string(),
          country: z.string(),
        })
        .transform(({ postal_code, ...address }) => ({ ...address, postalCode: postal_code }))
        .nullable(),
    }),
    bill_to: z.object({ name: z.string().nullable(), address: z.string().nullable() }).nullable(),
    sent_to: z.string().nullable(),
    lines: z.array(
      z.object({
        text: z.string(),
        quantity: z.int(),
        unit_cents: z.int(),
        total_cents: z.int(),
      }),
    ),
    subtotal_cents: z.int(),
    tax_basis_points: z.int(),
    tax_cents: z.int(),
    total_cents: z.int(),
    note: z.string().nullable(),
    created_at: utcTime,
    updated_at: utcTime,
    sent_at: utcTime.nullable(),
    email_failed_at: utcTime.nullable(),
    email_waits_until: utcTime.nullable(),
    paid_at: utcTime.nullable(),
    payment_method: z.enum(paymentMethods).nullable(),
    went_out_paid: z.boolean(),
  })
  .transform(
    (i): Invoice => ({
      id: i.id,
      businessId: i.business_id,
      jobId: i.job_id,
      number: i.number,
      version: i.version,
      previousVersionId: i.previous_version_id,
      status: i.status,
      canceledAt: i.canceled_at,
      canceledInvoices: i.canceled_invoices,
      estimateNumber: i.estimate_number,
      from: i.from,
      billTo: i.bill_to,
      sentTo: i.sent_to,
      lines: i.lines.map((l) => ({
        text: l.text,
        quantity: l.quantity,
        unitCents: l.unit_cents,
        totalCents: l.total_cents,
      })),
      subtotalCents: i.subtotal_cents,
      taxBasisPoints: i.tax_basis_points,
      taxCents: i.tax_cents,
      totalCents: i.total_cents,
      note: i.note,
      createdAt: i.created_at,
      updatedAt: i.updated_at,
      sentAt: i.sent_at,
      emailFailedAt: i.email_failed_at,
      emailWaitsUntil: i.email_waits_until,
      paidAt: i.paid_at,
      paymentMethod: i.payment_method,
      wentOutPaid: i.went_out_paid,
    }),
  );

const dbAnswer = z.union([
  z.object({
    outcome: z.enum([
      "created",
      "found",
      "edited",
      "sent",
      "revised",
      "paid",
      "undone",
      "resent",
      "canceled",
    ]),
    invoice: invoiceRow,
  }),
  z.object({ outcome: z.literal("deleted") }),
  z.object({ outcome: z.enum(invoiceRefusals) }),
]);

const pdfAnswer = z.union([
  z.object({ outcome: z.literal("ready"), path: z.string() }),
  z.object({ outcome: z.enum(invoiceRefusals) }),
]);

const toEmailAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ready"),
    invoice: z
      .object({
        number: z.int(),
        replaced: z.boolean(),
        canceled: z.boolean().default(false),
        newer_email: z.boolean().default(false),
        issued_on: z.iso.date(),
        sent_at: utcTime,
        sent_to: z.string(),
        business: z.object({
          name: z.string(),
          phone: z.string().nullable(),
          address: z.object({
            street: z.string(),
            unit: z.string().nullish(),
            city: z.string(),
            region: z.string(),
            postal_code: z.string(),
            country: z.string(),
          }),
        }),
        customer_name: z.string().nullable(),
        job_address: z.string().nullable(),
        lines: z.array(
          z
            .object({
              text: z.string(),
              quantity: z.int(),
              unit_cents: centsSchema,
              total_cents: centsSchema,
            })
            .transform((l) => ({
              text: l.text,
              quantity: l.quantity,
              unitCents: l.unit_cents,
              totalCents: l.total_cents,
            })),
        ),
        subtotal_cents: centsSchema,
        tax_basis_points: z.int(),
        tax_cents: centsSchema,
        total_cents: centsSchema,
        note: z.string().nullable(),
        paid_with: z.enum(paymentMethods).nullable(),
      })
      .transform((i) => ({
        number: i.number,
        replaced: i.replaced,
        canceled: i.canceled,
        newerEmail: i.newer_email,
        issuedOn: i.issued_on,
        sentAt: i.sent_at,
        sentTo: i.sent_to,
        business: i.business,
        customerName: i.customer_name,
        jobAddress: i.job_address,
        lines: i.lines,
        subtotalCents: i.subtotal_cents,
        taxBasisPoints: i.tax_basis_points,
        taxCents: i.tax_cents,
        totalCents: i.total_cents,
        note: i.note,
        paidWith: i.paid_with,
      })),
  }),
  z.object({ outcome: z.literal("skipped"), reason: z.enum(["not_found", "erased"]) }),
]);

const settledEmail: z.ZodType<SettledEmail> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("failed"), notifications: z.int() }),
  z.object({ outcome: z.enum(["cleared", "unchanged"]) }),
]);

/** What a repeat needs of the first answer. */
const storedAnswer = z.object({ invoice: invoiceSchema.pick({ id: true }) });

/** The changes in the database's snake case; keys the person left out stay out. */
const changesJson = ({ lines, taxBasisPoints, note }: InvoiceChanges) =>
  JSON.stringify({
    lines: lines?.map((l) => ({ text: l.text, quantity: l.quantity, unit_cents: l.unitCents })),
    tax_basis_points: taxBasisPoints,
    note,
  });

/** Runs one invoice function; a refusal throws, so nothing it did (or the key) is kept. Null: the draft is
 * deleted. */
async function runOrDelete(query: Query, sql: string, params: unknown[]): Promise<Invoice | null> {
  const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
  const answer = dbAnswer.parse(row?.answer);
  if ("invoice" in answer) return answer.invoice;
  if (answer.outcome === "deleted") return null;
  throw new Refused<InvoiceRefusal>(answer.outcome);
}

/** Every function but the two of a cancel answers an invoice. */
async function run(query: Query, sql: string, params: unknown[]): Promise<Invoice> {
  const invoice = await runOrDelete(query, sql, params);
  if (!invoice) throw new Error("An invoice function answered a deleted draft");
  return invoice;
}

export function createInvoicesRepo(db: Db, rateLimits: RateLimits): InvoicesRepo {
  const call = async (userId: string, sql: string, params: unknown[]): InvoiceResult => {
    try {
      return ok(await db.asCaller(userId, (query) => run(query, sql, params)));
    } catch (error) {
      if (error instanceof Refused) return err(error.code as InvoiceRefusal);
      throw error;
    }
  };

  /** Counts one email to the customer. Throws 429 when full, so the send or resend is undone. */
  const countEmail = async (query: Query, userId: string, { id, businessId, jobId }: Invoice) => {
    const [row] = await query<{ inbox: string | null }>(
      "select documents.invoice_inbox($1, $2) as inbox",
      [businessId, id],
    );
    // An email is never sent uncounted.
    if (!row?.inbox) throw new Error("A sent invoice has no inbox to count");
    const { inbox } = row;
    const full = await rateLimits.take(
      documentEmailLimits("invoice", { userId, businessId, jobId, inbox }),
      query,
    );
    if (full) throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
  };

  /**
   * Like `call`, once per Idempotency-Key. A repeat reads the invoice again as the caller.
   * `emails`: the call emails the customer. Only the first run counts, never a repeat or a refusal.
   * `readAgainWith`: the read of a repeat, when the write needs more rights than reading.
   */
  const callOnce = async (
    userId: string,
    scope: { businessId: string } & OnceRequest,
    sql: string,
    params: unknown[],
    { emails = false, readAgainWith = "documents.invoice($1, $2)" } = {},
  ): InvoiceResult => {
    const done = await onceAsCaller<{ invoice: Invoice }, InvoiceRefusal>(db, userId, scope, {
      work: async (query) => {
        const invoice = await run(query, sql, params);
        if (emails) await countEmail(query, userId, invoice);
        return { invoice };
      },
      readAgain: async (query, stored) => {
        const { id } = storedAnswer.parse(stored).invoice;
        return { invoice: await run(query, readAgainWith, [scope.businessId, id]) };
      },
    });
    return done.ok ? ok(done.value.value.invoice) : done;
  };

  return {
    // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
    create: (userId, { businessId, jobId, ...changes }, once) =>
      callOnce(
        userId,
        { businessId, ...once },
        "documents.create_invoice($1, $2, $3::text::jsonb)",
        [businessId, jobId, changesJson(changes)],
      ),
    forJob: (userId, { businessId, jobId }) =>
      call(userId, "documents.job_invoice($1, $2)", [businessId, jobId]),
    byId: (userId, { businessId, invoiceId }) =>
      call(userId, "documents.invoice($1, $2)", [businessId, invoiceId]),
    edit: (userId, { businessId, invoiceId, updatedAt, ...changes }) =>
      call(userId, "documents.edit_invoice($1, $2, $3::text::jsonb, $4)", [
        businessId,
        invoiceId,
        changesJson(changes),
        updatedAt ?? null,
      ]),
    send: (userId, { businessId, invoiceId, updatedAt, paymentMethod }, once) =>
      callOnce(
        userId,
        { businessId, ...once },
        "documents.send_invoice($1, $2, $3, $4)",
        [businessId, invoiceId, paymentMethod ?? null, updatedAt ?? null],
        { emails: true },
      ),
    revise: (userId, { businessId, invoiceId }, once) =>
      callOnce(userId, { businessId, ...once }, "documents.revise_invoice($1, $2)", [
        businessId,
        invoiceId,
      ]),
    pay: (userId, { businessId, invoiceId, paymentMethod }, once) =>
      callOnce(userId, { businessId, ...once }, "documents.pay_invoice($1, $2, $3)", [
        businessId,
        invoiceId,
        paymentMethod,
      ]),
    undoPaid: (userId, { businessId, invoiceId }, once) =>
      callOnce(
        userId,
        { businessId, ...once },
        "documents.undo_invoice_paid($1, $2)",
        [businessId, invoiceId],
        { readAgainWith: "documents.undone_invoice($1, $2)" },
      ),
    // Not callOnce: a deleted draft's answer has no invoice, so a repeat takes the id from the request.
    cancel: async (userId, { businessId, invoiceId, updatedAt }, once) => {
      const done = await onceAsCaller<{ invoice: Invoice | null }, InvoiceRefusal>(
        db,
        userId,
        { businessId, ...once },
        {
          work: async (query) => ({
            invoice: await runOrDelete(query, "documents.cancel_invoice($1, $2, $3)", [
              businessId,
              invoiceId,
              updatedAt,
            ]),
          }),
          readAgain: async (query) => ({
            invoice: await runOrDelete(query, "documents.canceled_invoice($1, $2)", [
              businessId,
              invoiceId,
            ]),
          }),
        },
      );
      return done.ok ? ok(done.value.value.invoice) : done;
    },
    resend: (userId, { businessId, invoiceId }, once) =>
      callOnce(
        userId,
        { businessId, ...once },
        "documents.resend_invoice($1, $2)",
        [businessId, invoiceId],
        { emails: true },
      ),
    pdf: (userId, { businessId, invoiceId }) =>
      db.asCaller(userId, async (query) => {
        // invoice_pdf decides who gets the file; invoice only adds the number.
        const [row] = await query<{ answer: unknown; number: unknown }>(
          `select documents.invoice_pdf($1, $2) as answer,
                  documents.invoice($1, $2) -> 'invoice' -> 'number' as number`,
          [businessId, invoiceId],
        );
        const answer = pdfAnswer.parse(row?.answer);
        return "path" in answer
          ? ok({
              bucket: INVOICES_BUCKET,
              path: answer.path,
              number: z.int().parse(row?.number),
            })
          : err(answer.outcome);
      }),
    toEmail: ({ businessId, invoiceId, emailId }) =>
      db.asSystem(async (query): Promise<InvoiceToEmailAnswer> => {
        const [row] = await query<{ answer: unknown }>(
          "select documents.invoice_to_email($1, $2, $3) as answer",
          [businessId, invoiceId, emailId],
        );
        return toEmailAnswer.parse(row?.answer);
      }),
    holdEmail: ({ businessId, invoiceId, emailId, until }) =>
      db.asSystem(async (query) => {
        await query("select documents.hold_invoice_email($1, $2, $3, $4)", [
          businessId,
          invoiceId,
          emailId,
          until.toISOString(),
        ]);
      }),
    settleEmail: ({ businessId, invoiceId, emailId, failed }) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select documents.settle_invoice_email($1, $2, $3, $4) as answer",
          [businessId, invoiceId, emailId, failed],
        );
        return settledEmail.parse(row?.answer);
      }),
  };
}
