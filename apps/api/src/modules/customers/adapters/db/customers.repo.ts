// Postgres side of CustomersRepo: customers.find_by_phone (migrations 20261213211500, B83).
import type { Customer, CustomerLookup } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { CustomersRepo } from "../../application/ports";

const customerFields = {
  id: z.uuid(),
  business_id: z.uuid(),
  phone: z.string(),
  name: z.string().nullable(),
  last_address: z.string().nullable(),
  job_count: z.int(),
};

const toCustomer = (c: z.infer<z.ZodObject<typeof customerFields>>): Customer => ({
  id: c.id,
  businessId: c.business_id,
  phone: c.phone,
  name: c.name,
  pastJobCount: c.job_count,
  lastAddress: c.last_address,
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
  };
}
