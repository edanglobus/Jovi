// Postgres side of TechPayRepo: analytics.tech_pay_of and audit.record_tech_pay_export
// (migration 20261218235000).
import type { TechPay, TechPayNumbers } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { TechPayRepo } from "../../application/ports";

const numbers = {
  jobs_done: z.int(),
  revenue_cents: z.int(),
  parts_paid_back_cents: z.int(),
  share_cents: z.int(),
};

const toNumbers = (n: z.infer<z.ZodObject<typeof numbers>>): TechPayNumbers => ({
  jobsDone: n.jobs_done,
  revenueCents: n.revenue_cents,
  partsPaidBackCents: n.parts_paid_back_cents,
  shareCents: n.share_cents,
});

const answerSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("not_found") }),
  z.object({
    outcome: z.literal("ok"),
    time_zone: z.string(),
    month: z.string(),
    techs: z.array(z.object({ tech_id: z.uuid(), name: z.string().nullable(), ...numbers })),
    total: z.object(numbers),
  }),
]);

export function createTechPayRepo(db: Db): TechPayRepo {
  return {
    read: (userId, businessId, month) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.tech_pay_of($1, $2) as answer",
          [businessId, month],
        );
        const answer = answerSchema.parse(row?.answer);
        if (answer.outcome === "not_found") return null;
        return {
          timeZone: answer.time_zone,
          month: answer.month,
          techs: answer.techs.map((t) => ({ techId: t.tech_id, name: t.name, ...toNumbers(t) })),
          total: toNumbers(answer.total),
        } satisfies TechPay;
      }),
    recordExport: (userId, businessId, techs) =>
      db.asCaller(userId, async (query) => {
        await query("select audit.record_tech_pay_export($1, $2)", [businessId, techs]);
      }),
  };
}
