// Postgres side of ReviewRequestRepo: messaging.review_request_email (migration 20261219101000,
// B127) and hold_review_request (B692). Runs with no caller: the review request queue item (B201).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { ReviewRequestFacts, ReviewRequestRepo } from "../../application/ports";
import { logoId, postalAddress } from "./email.repo";

const reviewRequestAnswer: z.ZodType<ReviewRequestFacts> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("send"),
    to: z.string(),
    customerName: z.string().nullable(),
    techName: z.string().nullable(),
    name: z.string(),
    phone: z.string().nullable(),
    address: postalAddress,
    suppressed: z.boolean(),
    placeId: z.string(),
    logoId,
  }),
  z.object({
    outcome: z.literal("skipped"),
    reason: z.enum(["not_found", "no_email", "no_place_id", "too_late"]),
  }),
]);

export function createReviewRequestRepo(db: Db): ReviewRequestRepo {
  return {
    facts: (businessId, jobId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.review_request_email($1, $2) as answer",
          [businessId, jobId],
        );
        return reviewRequestAnswer.parse(row?.answer);
      }),
    hold: (businessId, jobId, until) =>
      db.asSystem(async (query) => {
        await query("select messaging.hold_review_request($1, $2, $3)", [businessId, jobId, until]);
      }),
  };
}
