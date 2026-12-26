// Postgres side of OutsideTechsRepo: identity.list_outside_techs, identity.edit_outside_tech and
// identity.remove_outside_tech (migration 20261226220100).
import type { OutsideTech } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  EditOutsideTechOutcome,
  OutsideTechsRepo,
  RemoveOutsideTechOutcome,
} from "../../application/ports";

const techRow = z
  .object({
    tech_id: z.string(),
    name: z.string(),
    phone: z.string(),
    tech_percent: z.int().nullable(),
    jobs: z.int(),
    asked_to_join_at: z.string().nullable(),
  })
  .transform(
    (t): OutsideTech => ({
      techId: t.tech_id,
      name: t.name,
      phone: t.phone,
      techPercent: t.tech_percent,
      jobs: t.jobs,
      askedToJoinAt:
        t.asked_to_join_at === null ? null : new Date(t.asked_to_join_at).toISOString(),
    }),
  );

const editAnswer: z.ZodType<EditOutsideTechOutcome> = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("saved"), outside_tech: techRow })
    .transform((a) => ({ outcome: a.outcome, outsideTech: a.outside_tech })),
  z.object({ outcome: z.enum(["already_member", "outside_tech_phone_taken", "not_found"]) }),
]);

const removeAnswer: z.ZodType<RemoveOutsideTechOutcome> = z.object({
  outcome: z.enum(["removed", "has_open_job", "open_balance", "not_found"]),
});

export function createOutsideTechsRepo(db: Db): OutsideTechsRepo {
  return {
    list: (userId, { businessId, beforeId, rows }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.list_outside_techs($1, $2, $3) as answer",
          [businessId, beforeId, rows],
        );
        return z.array(techRow).parse(row?.answer);
      }),
    edit: (userId, { businessId, techId, name, phone, techPercent }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.edit_outside_tech($1, $2, $3, $4, $5) as answer",
          [businessId, techId, name ?? null, phone ?? null, techPercent ?? null],
        );
        return editAnswer.parse(row?.answer);
      }),
    remove: (userId, businessId, techId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.remove_outside_tech($1, $2) as answer",
          [businessId, techId],
        );
        return removeAnswer.parse(row?.answer);
      }),
  };
}
