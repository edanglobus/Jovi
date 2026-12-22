// Postgres side of InvoicesRepo: the documents.* invoice functions (migration 20261222190000),
// with the Idempotency-Key claimed in the write's own transaction.
import {
  err,
  type Invoice,
  invoiceSchema,
  invoiceStatuses,
  ok,
  paymentMethods,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import {
  type InvoiceChanges,
  type InvoiceRefusal,
  type InvoiceResult,
  type InvoicesRepo,
  invoiceRefusals,
  type OnceRequest,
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
    paid_at: utcTime.nullable(),
    payment_method: z.enum(paymentMethods).nullable(),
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
      paidAt: i.paid_at,
      paymentMethod: i.payment_method,
    }),
  );

const dbAnswer = z.union([
  z.object({
    outcome: z.enum(["created", "found", "edited", "sent", "revised", "paid"]),
    invoice: invoiceRow,
  }),
  z.object({ outcome: z.enum(invoiceRefusals) }),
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

/** Thrown inside the transaction to roll it back, the key claim too. */
class Refused extends Error {
  constructor(readonly refusal: InvoiceRefusal) {
    super(refusal);
  }
}

/** Runs one invoice function; a refusal throws, so nothing it did (or the key) is kept. */
async function run(query: Query, sql: string, params: unknown[]): Promise<Invoice> {
  const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
  const answer = dbAnswer.parse(row?.answer);
  if ("invoice" in answer) return answer.invoice;
  throw new Refused(answer.outcome);
}

const isRefusedByDb = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "42501";

async function toResult(work: Promise<Invoice>): InvoiceResult {
  try {
    return ok(await work);
  } catch (error) {
    if (error instanceof Refused) return err(error.refusal);
    throw error;
  }
}

export function createInvoicesRepo(db: Db): InvoicesRepo {
  const call = (userId: string, sql: string, params: unknown[]) =>
    toResult(db.asCaller(userId, (query) => run(query, sql, params)));

  /** Like `call`, once per Idempotency-Key. A repeat reads the invoice again as the caller, so a
   * tech whose access ended does not get the customer's details from the first answer. */
  const callOnce = (
    userId: string,
    scope: { businessId: string } & OnceRequest,
    sql: string,
    params: unknown[],
  ) =>
    toResult(
      db.asCaller(userId, async (query) => {
        let claimed = false;
        try {
          const done = await onceOnly(query, scope, async () => {
            claimed = true;
            return { invoice: await run(query, sql, params) };
          });
          if (done.outcome === "reused") throw new Refused("idempotency_key_reused");
          if (done.outcome === "first") return done.value.invoice;
          claimed = true;
          const { id } = storedAnswer.parse(done.answer).invoice;
          return await run(query, "documents.invoice($1, $2)", [scope.businessId, id]);
        } catch (error) {
          // The key claim refuses (42501) only a caller who is not a member now, e.g. removed
          // after their token was issued: that is not_found, like every other invoice call.
          if (!claimed && isRefusedByDb(error)) throw new Refused("not_found");
          throw error;
        }
      }),
    );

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
    edit: (userId, { businessId, invoiceId, ...changes }) =>
      call(userId, "documents.edit_invoice($1, $2, $3::text::jsonb)", [
        businessId,
        invoiceId,
        changesJson(changes),
      ]),
    send: (userId, { businessId, invoiceId, paymentMethod }, once) =>
      callOnce(userId, { businessId, ...once }, "documents.send_invoice($1, $2, $3)", [
        businessId,
        invoiceId,
        paymentMethod ?? null,
      ]),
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
  };
}
