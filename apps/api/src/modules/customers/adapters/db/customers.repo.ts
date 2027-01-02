// Postgres side of CustomersRepo: customers.find_by_phone (migrations 20261213211500, B83),
// customers.erase (20261215020200, B59), customers.search and customers.by_id (20261215053000,
// B25; the list is customers.list since 20270106000000, B1002; search last address and last job 20261215064100, B105; by_id money
// and last job 20261223223000, B502), customers.edit (20261223230000, B503).
// Company and properties: 20261225230000 (B620). By last job: 20261226180000 (B580). Who typed the email: 20261226140000 (B596).
import {
  type Customer,
  type CustomerCard,
  type CustomerFilters,
  type CustomerLookup,
  customerPropertySchema,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type {
  CustomerSearchRows,
  CustomersRepo,
  EditAnswer,
  EraseAnswer,
} from "../../application/ports";

const customerFields = {
  id: z.uuid(),
  business_id: z.uuid(),
  phone: z.string(),
  name: z.string().nullable(),
  last_address: z.string().nullable(),
  job_count: z.int(),
  email: z.string().nullable(),
  company: z.string().nullable(),
  properties: z.array(customerPropertySchema),
};

const toCustomer = (c: z.infer<z.ZodObject<typeof customerFields>>): Customer => ({
  id: c.id,
  businessId: c.business_id,
  phone: c.phone,
  name: c.name,
  pastJobCount: c.job_count,
  lastAddress: c.last_address,
  email: c.email,
  company: c.company,
  properties: c.properties,
});

/** customers.answer() as the API shape. Jobs reads it too (create job answers the customer). */
export const customerRow = z.object(customerFields).transform(toCustomer);

const findAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("found"),
      ...customerFields,
      last_job_amount_cents: z.int().min(0).nullable(),
    })
    .transform(
      (c): CustomerLookup => ({ ...toCustomer(c), lastJobAmountCents: c.last_job_amount_cents }),
    ),
  z.object({ outcome: z.literal("not_found") }).transform(() => null),
]);

const eraseAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("erased"),
      id: z.uuid(),
      business_id: z.uuid(),
      erased_at: utcTime,
    })
    .transform(
      (e): EraseAnswer => ({
        outcome: "erased",
        customer: {
          id: e.id,
          businessId: e.business_id,
          erasedAt: e.erased_at,
        },
      }),
    ),
  z.object({ outcome: z.enum(["has_open_job", "not_found"]) }),
]);

/** What a customer paid and their last job: the list and the card read the same two fields. */
const moneyFields = {
  spent_cents: z.int(),
  last_job: z
    .object({ start: utcTime, job_type: z.string() })
    .transform((job) => ({ start: job.start, jobType: job.job_type }))
    .nullable(),
};

const searchAnswer = z
  .object({
    items: z.array(
      z
        .object({
          id: z.uuid(),
          business_id: z.uuid(),
          name: z.string().nullable(),
          company: z.string().nullable(),
          phone: z.string(),
          past_job_count: z.int(),
          last_address: z.string().nullable(),
          ...moneyFields,
          owes_cents: z.int().nullable(),
          at: z.string(),
        })
        .transform((r) => ({
          // The cursor keeps the database's own text, so microseconds survive.
          at: r.at,
          item: {
            id: r.id,
            businessId: r.business_id,
            name: r.name,
            company: r.company,
            phone: r.phone,
            pastJobCount: r.past_job_count,
            spentCents: r.spent_cents,
            owesCents: r.owes_cents,
            lastAddress: r.last_address,
            lastJob: r.last_job,
          },
        })),
    ),
    total: z.int(),
  })
  .transform((a): CustomerSearchRows => a);

/** The filters as customers.filtered_ids reads them; JSON leaves out what was not asked. */
const filterRow = (f: CustomerFilters) => ({
  standing: f.standing,
  last_job: f.lastJob,
  job_count: f.jobCount,
  paid_cents: f.paidCents,
  owes_cents: f.owesCents,
  job_type_ids: f.jobTypeIds,
  cities: f.cities,
  tech_ids: f.techIds,
});

/** The card: customers.by_id and customers.edit answer the same fields. */
const cardFields = {
  ...customerFields,
  ...moneyFields,
  created_at: utcTime,
  email_added_by: z.object({ name: z.string().nullable() }).nullable(),
};

const toCard = (c: z.infer<z.ZodObject<typeof cardFields>>): CustomerCard => ({
  ...toCustomer(c),
  spentCents: c.spent_cents,
  lastJob: c.last_job,
  createdAt: c.created_at,
  emailAddedBy: c.email_added_by,
});

const byIdAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), ...cardFields }).transform(toCard),
  z.object({ outcome: z.literal("not_found") }).transform(() => null),
]);

const editAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("edited"), ...cardFields })
    .transform((c): EditAnswer => ({ outcome: "edited", customer: toCard(c) })),
  z.object({ outcome: z.enum(["phone_taken", "not_found"]) }),
]);

export function createCustomersRepo(db: Db): CustomersRepo {
  return {
    findByPhone: (userId, businessId, phone) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select customers.find_by_phone($1, $2) as answer",
          [businessId, phone],
        );
        return findAnswer.parse(row?.answer);
      }),
    erase: (userId, businessId, customerId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select customers.erase($1, $2) as answer", [
          businessId,
          customerId,
        ]);
        return eraseAnswer.parse(row?.answer);
      }),
    search: (userId, r) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select customers.list($1, $2, $3, $4, $5, $6, $7, $8::text::jsonb) as answer",
          [
            r.businessId,
            r.term,
            r.digits,
            r.after?.at ?? null,
            r.after?.id ?? null,
            r.rows,
            r.sort,
            r.filters && JSON.stringify(filterRow(r.filters)),
          ],
        );
        return searchAnswer.parse(row?.answer);
      }),
    byId: (userId, businessId, customerId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select customers.by_id($1, $2) as answer", [
          businessId,
          customerId,
        ]);
        return byIdAnswer.parse(row?.answer);
      }),
    edit: (userId, businessId, customerId, { lastAddress, ...changes }) =>
      db.asCaller(userId, async (query) => {
        // JSON leaves out undefined, so only the sent fields reach the database. $3::text::jsonb:
        // the driver would send a bound string as one JSON string (learnings).
        const [row] = await query<{ answer: unknown }>(
          "select customers.edit($1, $2, $3::text::jsonb) as answer",
          [businessId, customerId, JSON.stringify({ ...changes, last_address: lastAddress })],
        );
        return editAnswer.parse(row?.answer);
      }),
  };
}
