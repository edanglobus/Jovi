// Postgres side of CustomerFiltersRepo (B1002, migration 20270106000000): customers.filter_choices,
// customers.list_saved_filters and customers.save_filters.
import { customerFiltersSchema, customerOrders, type SavedCustomerFilter } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { CustomerFiltersRepo, SaveFiltersAnswer } from "../../application/ports";

const choice = z.object({ id: z.uuid(), name: z.string() });
const choicesAnswer = z
  .object({ job_types: z.array(choice), cities: z.array(z.string()), techs: z.array(choice) })
  .transform((a) => ({ jobTypes: a.job_types, cities: a.cities, techs: a.techs }));

const savedRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    name: z.string(),
    filters: z.object({ filters: customerFiltersSchema, order: z.enum(customerOrders) }),
    updated_at: utcTime,
  })
  .transform(
    (r): SavedCustomerFilter => ({
      id: r.id,
      businessId: r.business_id,
      name: r.name,
      ...r.filters,
      updatedAt: r.updated_at,
    }),
  );

const listAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("ok"), saved_filters: z.array(savedRow) })
    .transform((a) => a.saved_filters),
  z.object({ outcome: z.literal("not_found") }).transform(() => null),
]);

const saveAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("ok"), saved_filter: savedRow })
    .transform((a): SaveFiltersAnswer => ({ outcome: "ok", savedFilter: a.saved_filter })),
  z.object({ outcome: z.enum(["not_found", "too_many"]) }),
]);

export function createCustomerFiltersRepo(db: Db): CustomerFiltersRepo {
  const ask = (userId: string, text: string, params: unknown[]) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(text, params);
      return row?.answer;
    });
  return {
    choices: async (userId, businessId) =>
      choicesAnswer.parse(
        await ask(userId, "select customers.filter_choices($1) as answer", [businessId]),
      ),
    listSaved: async (userId, businessId) =>
      listAnswer.parse(
        await ask(userId, "select customers.list_saved_filters($1) as answer", [businessId]),
      ),
    save: async (userId, { businessId, name, filters, order }) =>
      saveAnswer.parse(
        await ask(userId, "select customers.save_filters($1, $2, $3::text::jsonb) as answer", [
          businessId,
          name,
          JSON.stringify({ filters, order }),
        ]),
      ),
  };
}
