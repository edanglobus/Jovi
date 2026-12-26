// Postgres side of billing: billing.take and billing.give_back (migration 20261227010100, B677).
import type { PaidFeature } from "@jovi/shared";
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";

export interface FeatureUse {
  businessId: string;
  feature: PaidFeature;
  /** An event id, an email id or the app's session token. Never a phone, an email or a name. */
  key: string;
  /** The person who asks. Without one it runs as the system (outbox, queue). */
  userId?: string | undefined;
}

const takeAnswer = z.object({
  outcome: z.enum(["taken", "not_in_plan", "limit_reached", "paused"]),
});
const giveBackAnswer = z.object({ outcome: z.enum(["given_back", "nothing"]) });

export type TakeOutcome = z.infer<typeof takeAnswer>["outcome"];
export type GiveBackOutcome = z.infer<typeof giveBackAnswer>["outcome"];

export function createBillingRepo(db: Db) {
  const run = <T>(userId: string | undefined, work: (query: Query) => Promise<T>) =>
    userId === undefined ? db.asSystem(work) : db.asCaller(userId, work);

  return {
    take: (use: FeatureUse & { units?: number | undefined }): Promise<TakeOutcome> =>
      run(use.userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select billing.take($1, $2, $3, $4) as answer",
          [use.businessId, use.feature, use.key, use.units ?? 1],
        );
        return takeAnswer.parse(row?.answer).outcome;
      }),
    giveBack: (use: FeatureUse): Promise<GiveBackOutcome> =>
      run(use.userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select billing.give_back($1, $2, $3) as answer",
          [use.businessId, use.feature, use.key],
        );
        return giveBackAnswer.parse(row?.answer).outcome;
      }),
  };
}
