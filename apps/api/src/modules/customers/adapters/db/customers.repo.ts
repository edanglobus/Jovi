// Postgres side of CustomersRepo: customers.find_by_phone (migration 20261213211500).
import type { Customer } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { CustomersRepo } from "../../application/ports";

const findAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("found"),
      id: z.string(),
      business_id: z.string(),
      phone: z.string(),
      name: z.string().nullable(),
      last_address: z.string().nullable(),
      job_count: z.int(),
    })
    .transform(
      (c): Customer => ({
        id: c.id,
        businessId: c.business_id,
        phone: c.phone,
        name: c.name,
        pastJobCount: c.job_count,
        lastAddress: c.last_address,
      }),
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
