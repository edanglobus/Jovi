// Postgres side of MoneyToActOnRepo: analytics.money_to_act_on (migration 20261224130000).
import { err, estimateResults, MAX_ESTIMATES_COUNTED, ok } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { MoneyToActOnRepo } from "../../application/ports";
import { camelKeys } from "./camel-keys";

// Drops any key it does not name, so nothing the function might add later leaks out.
const answerSchema = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    timeZone: z.string(),
    unpaidDays: z.array(z.object({ days: z.int(), invoices: z.int(), totalCents: z.int() })),
    estimates: z.array(z.object({ result: z.enum(estimateResults), totalCents: z.int() })),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createMoneyToActOnRepo(db: Db): MoneyToActOnRepo {
  return {
    read: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.money_to_act_on($1, $2) as answer",
          [businessId, MAX_ESTIMATES_COUNTED],
        );
        const answer = answerSchema.parse(camelKeys(row?.answer));
        return answer.outcome === "ok" ? ok(answer) : err(answer.outcome);
      }),
  };
}
