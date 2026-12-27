// What making a personal link and a link for anyone share (B653, B663): the Idempotency-Key, claimed in
// the write's own transaction, and the day's count.
import { JOB_LINKS_PER_DAY, ok, type Result } from "@jovi/shared";
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";
import { rateLimited } from "../../../../platform/errors";
import { onceAsCaller } from "../../../../platform/idempotency";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import type { LinkOnce } from "../../application/ports";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Only the id is stored with the key: never the link, the phone or the message. */
const storedAnswer = z.object({ linkId: z.uuid() });

/** Both throw `Refused` to roll back. `again` is the repeat of the key, with the id of the first link. */
interface MakeSteps<Made> {
  first: (query: Query) => Promise<Made>;
  again: (query: Query, linkId: string) => Promise<Made>;
}

export function linkMaker(db: Db, rateLimits: RateLimits) {
  return {
    /** Last in the transaction: a refused send counts nothing, and the counter stays locked shortly. */
    countLink: async (query: Query, businessId: string) => {
      const full = await rateLimits.take(
        [
          {
            name: "job_links_per_business",
            key: businessId,
            limit: JOB_LINKS_PER_DAY,
            windowMs: DAY_MS,
          },
        ],
        query,
      );
      if (full) throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
    },

    makeOnce: async <Made extends { link: { id: string } }, Refusal extends string>(
      userId: string,
      { businessId }: { businessId: string },
      once: LinkOnce,
      { first, again }: MakeSteps<Made>,
    ): Promise<Result<Made, Refusal | "idempotency_key_reused" | "not_found">> => {
      // Beside the stored answer, which keeps only the id.
      const answer: { made?: Made } = {};
      const keep = (made: Made) => {
        answer.made = made;
        return { linkId: made.link.id };
      };
      const done = await onceAsCaller<{ linkId: string }, Refusal>(
        db,
        userId,
        { businessId, ...once },
        {
          work: async (query) => keep(await first(query)),
          readAgain: async (query, stored) =>
            keep(await again(query, storedAnswer.parse(stored).linkId)),
        },
      );
      if (!done.ok) return done;
      if (!answer.made) throw new Error("A made link has no answer");
      return ok(answer.made);
    },
  };
}
