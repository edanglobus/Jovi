// Postgres side of GetStartedRepo: analytics.get_started, analytics.hide_get_started,
// analytics.confirm_get_started_setup (migration 20261223222000) and analytics.get_started_needed
// (20261224030000). The database reads each step from data and checks the caller live.
import { type GetStarted, getStartedStepKeys } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { GetStartedRepo } from "../../application/ports";

const answerSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("not_found") }),
  z.object({
    outcome: z.literal("ok"),
    steps: z.array(z.object({ key: z.enum(getStartedStepKeys), done: z.boolean() })),
    done_count: z.int(),
    all_done: z.boolean(),
    hidden: z.boolean(),
    show: z.boolean(),
  }),
]);

function toGetStarted(answer: unknown): GetStarted | null {
  const parsed = answerSchema.parse(answer);
  if (parsed.outcome === "not_found") return null;
  return {
    steps: parsed.steps,
    doneCount: parsed.done_count,
    allDone: parsed.all_done,
    hidden: parsed.hidden,
    show: parsed.show,
  };
}

export function createGetStartedRepo(db: Db): GetStartedRepo {
  const call = (userId: string, statement: string, businessId: string) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(statement, [businessId]);
      return toGetStarted(row?.answer);
    });
  return {
    read: (userId, businessId) =>
      call(userId, "select analytics.get_started($1) as answer", businessId),
    readNeeded: (userId, businessId) =>
      call(userId, "select analytics.get_started_needed($1) as answer", businessId),
    hide: (userId, businessId) =>
      call(userId, "select analytics.hide_get_started($1) as answer", businessId),
    confirmSetup: (userId, businessId) =>
      call(userId, "select analytics.confirm_get_started_setup($1) as answer", businessId),
  };
}
