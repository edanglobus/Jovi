// Postgres side of billing: billing.take and billing.give_back (migration 20261227010100, B677).
import type { PaidFeature } from "@jovi/shared";
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";

export interface FeatureUse {
  businessId: string;
  feature: PaidFeature;
  /** An event id, an email id or the app's session token. Never a phone, an email or a name. */
  key: string;
  /** The person who asks, or the system (outbox, queue). Always said: the system skips the check
   * that the person is in the business. */
  as: { userId: string } | "system";
}

const takeAnswer = z.object({
  outcome: z.enum(["taken", "not_in_plan", "limit_reached", "paused"]),
});
const giveBackAnswer = z.object({ outcome: z.enum(["given_back", "nothing"]) });

export type TakeOutcome = z.infer<typeof takeAnswer>["outcome"];
export type GiveBackOutcome = z.infer<typeof giveBackAnswer>["outcome"];

export function createBillingRepo(db: Db) {
  const run = <T>(as: FeatureUse["as"], work: (query: Query) => Promise<T>) =>
    as === "system" ? db.asSystem(work) : db.asCaller(as.userId, work);

  // `async`, so outsideTransaction answers with a refused promise and not a plain throw.
  return {
    take: async (use: FeatureUse & { units?: number | undefined }): Promise<TakeOutcome> =>
      run(use.as, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select billing.take($1, $2, $3, $4) as answer",
          [use.businessId, use.feature, use.key, use.units ?? 1],
        );
        return takeAnswer.parse(row?.answer).outcome;
      }),
    giveBack: async (use: FeatureUse): Promise<GiveBackOutcome> =>
      run(use.as, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select billing.give_back($1, $2, $3) as answer",
          [use.businessId, use.feature, use.key],
        );
        return giveBackAnswer.parse(row?.answer).outcome;
      }),
  };
}
