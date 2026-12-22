// Postgres side of FeedbackRepo: support.sender_is_member, support.send_feedback and
// support.feedback_email (migration 20261222131000), with the Idempotency-Key claimed in the
// send's own transaction.
import { sentFeedbackSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type { FeedbackFacts, FeedbackRepo, SendCheck, SendOutcome } from "../../application/ports";

const utc = z.string().transform((at) => new Date(at).toISOString());

const sendAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("sent"), id: z.uuid(), created_at: utc }),
  z.object({ outcome: z.literal("not_found") }),
]);

const emailAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    feedbackId: z.uuid(),
    businessId: z.uuid(),
    businessName: z.string(),
    senderId: z.uuid(),
    senderName: z.string().nullable(),
    screen: z.string(),
    appVersion: z.string(),
    device: z.string(),
    text: z.string(),
    createdAt: utc,
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

/** Thrown inside the transaction to roll it back, the key claim too. */
class NotMember extends Error {}

/** Thrown by `check` to roll back a new key's claim: the real claim is `send`'s. */
class NewKey extends Error {}

const firstAnswer = (answer: unknown) =>
  z.object({ feedback: sentFeedbackSchema }).parse(answer).feedback;

export function createSupportRepo(db: Db): FeedbackRepo {
  return {
    check: async (userId, { businessId, key, requestHash }): Promise<SendCheck> => {
      try {
        return await db.asCaller(userId, async (query): Promise<SendCheck> => {
          const [row] = await query<{ member: boolean }>(
            "select support.sender_is_member($1) as member",
            [businessId],
          );
          if (row?.member !== true) return { outcome: "not_found" };
          const once = await onceOnly(query, { businessId, key, requestHash }, async () => {
            throw new NewKey();
          });
          if (once.outcome === "repeat") {
            return { outcome: "repeat", feedback: firstAnswer(once.answer) };
          }
          return { outcome: "reused" };
        });
      } catch (error) {
        if (error instanceof NewKey) return { outcome: "new" };
        throw error;
      }
    },
    send: async (userId, { businessId, input, key, requestHash }): Promise<SendOutcome> => {
      try {
        const once = await db.asCaller(userId, (query) =>
          onceOnly(query, { businessId, key, requestHash }, async () => {
            const [row] = await query<{ answer: unknown }>(
              "select support.send_feedback($1, $2, $3, $4, $5) as answer",
              [businessId, input.text, input.screen, input.appVersion, input.device],
            );
            const saved = sendAnswer.parse(row?.answer);
            if (saved.outcome === "not_found") throw new NotMember();
            return { feedback: { id: saved.id, createdAt: saved.created_at } };
          }),
        );
        if (once.outcome === "reused") return { outcome: "reused" };
        if (once.outcome === "first") return { outcome: "sent", feedback: once.value.feedback };
        return { outcome: "repeat", feedback: firstAnswer(once.answer) };
      } catch (error) {
        if (error instanceof NotMember) return { outcome: "not_found" };
        throw error;
      }
    },
    emailFacts: async (feedbackId): Promise<FeedbackFacts | null> => {
      const [row] = await db.asSystem((query) =>
        query<{ answer: unknown }>("select support.feedback_email($1) as answer", [feedbackId]),
      );
      const facts = emailAnswer.parse(row?.answer);
      if (facts.outcome === "not_found") return null;
      const { outcome: _, ...found } = facts;
      return found;
    },
  };
}
