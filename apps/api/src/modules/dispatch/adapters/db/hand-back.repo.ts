// Postgres side of HandBackRepo: dispatch.hand_back (migration 20261215102500), with the
// Idempotency-Key claimed in the same transaction.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type { HandBackOutcome, HandBackRepo } from "../../application/ports";

const handBackAnswer = z.object({ outcome: z.enum(["handed_back", "illegal", "not_found"]) });

/** Thrown inside the transaction to roll it back (the key claim too) with an outcome. */
class Refused extends Error {
  constructor(readonly outcome: "not_found" | "illegal") {
    super(outcome);
  }
}

export function createHandBackRepo(db: Db): HandBackRepo {
  return {
    handBack: async (userId, request): Promise<HandBackOutcome> => {
      try {
        const once = await db.asCaller(userId, (query) =>
          onceOnly(
            query,
            { businessId: request.businessId, key: request.key, requestHash: request.requestHash },
            async () => {
              const [row] = await query<{ answer: unknown }>(
                "select dispatch.hand_back($1, $2, $3) as answer",
                [request.businessId, request.jobId, request.reason],
              );
              const saved = handBackAnswer.parse(row?.answer);
              if (saved.outcome !== "handed_back") throw new Refused(saved.outcome);
              // 204 has no body; the stored answer only marks the key as done.
              return {};
            },
          ),
        );
        if (once.outcome === "first") return "handed_back";
        return once.outcome;
      } catch (error) {
        if (error instanceof Refused) return error.outcome;
        throw error;
      }
    },
  };
}
