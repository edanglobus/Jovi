// Postgres side of JobMoneyRepo: jobs.job_money (migration 20261221103000), B316.
import { moneyParties, paymentMethods } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobMoneyOutcome, JobMoneyRepo } from "../../application/ports";

const moneyRow = z.object({
  amount_cents: z.int(),
  payment_method: z.enum(paymentMethods),
  paid_to: z.enum(moneyParties),
  tech_percent: z.int(),
  tech_name: z.string().nullable(),
  business_name: z.string(),
  tech_share_cents: z.int(),
  business_share_cents: z.int(),
  parts_by_tech_cents: z.int(),
  parts_by_business_cents: z.int(),
});

const moneyAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), money: moneyRow }).transform(
    ({ money: m }): JobMoneyOutcome => ({
      outcome: "found",
      money: {
        amountCents: m.amount_cents,
        paymentMethod: m.payment_method,
        paidTo: m.paid_to,
        techPercent: m.tech_percent,
        techName: m.tech_name,
        businessName: m.business_name,
        techShareCents: m.tech_share_cents,
        businessShareCents: m.business_share_cents,
        partsByTechCents: m.parts_by_tech_cents,
        partsByBusinessCents: m.parts_by_business_cents,
      },
    }),
  ),
  z.object({ outcome: z.literal("not_found") }),
  z.object({ outcome: z.literal("illegal") }),
]);

export function createJobMoneyRepo(db: Db): JobMoneyRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.job_money($1, $2) as answer", [
          businessId,
          jobId,
        ]);
        return moneyAnswer.parse(row?.answer);
      }),
  };
}
