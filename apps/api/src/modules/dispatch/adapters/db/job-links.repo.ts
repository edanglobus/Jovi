// Postgres side of JobLinksRepo: the link functions of dispatch (migration 20261227000100), with the
// Idempotency-Key claimed in the write's own transaction.
import { err, JOB_LINKS_PER_DAY, type JobLink, jobLinkStates, ok, type Result } from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { rateLimited } from "../../../../platform/errors";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import type { LinkFacts } from "../../application/link-message";
import {
  type JobLinksRepo,
  type LinkOnce,
  type LinkRefusal,
  linkRefusals,
  type MadeLink,
} from "../../application/ports";

const DAY_MS = 24 * 60 * 60 * 1000;

const linkRow = z
  .object({
    id: z.uuid(),
    tech_id: z.uuid(),
    name: z.string().nullable(),
    phone: z.string().nullable(),
    state: z.enum(jobLinkStates),
    made_at: utcTime,
    ends_at: utcTime.nullable(),
    ended_at: utcTime.nullable(),
  })
  .transform(
    (l): JobLink => ({
      id: l.id,
      techId: l.tech_id,
      name: l.name,
      phone: l.phone,
      state: l.state,
      madeAt: l.made_at,
      endsAt: l.ends_at,
      endedAt: l.ended_at,
    }),
  );

/** What dispatch.link_facts answers; the page reads more beside it (job-link-page.repo.ts). */
export const factsFields = z.object({
  job_type: z.string(),
  city: z.string().nullable(),
  postal_code: z.string().nullable(),
  starts_at: z
    .string()
    .transform((at) => new Date(at))
    .nullable(),
  time_zone: z.string(),
});
export const factsOf = (f: z.output<typeof factsFields>): LinkFacts => ({
  jobType: f.job_type,
  city: f.city,
  postalCode: f.postal_code,
  startsAt: f.starts_at,
  timeZone: f.time_zone,
});
const factsRow = factsFields.transform(factsOf);

const refusal = z.object({ outcome: z.enum(linkRefusals) });
const madeAnswer = z.union([
  z.object({ outcome: z.literal("made"), link: linkRow, facts: factsRow }),
  refusal,
]);
const listAnswer = z.union([
  z.object({ outcome: z.literal("found"), links: z.array(linkRow) }),
  refusal,
]);
const stopAnswer = z.union([z.object({ outcome: z.literal("stopped"), link: linkRow }), refusal]);

/** Only the id is stored with the key: never the link, the phone or the message. */
const storedAnswer = z.object({ linkId: z.uuid() });

export function createJobLinksRepo(db: Db, rateLimits: RateLimits): JobLinksRepo {
  const answerOf = async (query: Query, sql: string, params: unknown[]) =>
    (await query<{ answer: unknown }>(`select ${sql} as answer`, params))[0]?.answer;

  const make = async (query: Query, sql: string, params: unknown[]): Promise<MadeLink> => {
    const answer = madeAnswer.parse(await answerOf(query, sql, params));
    if (answer.outcome !== "made") throw new Refused(answer.outcome);
    return { link: answer.link, facts: answer.facts };
  };

  /** Last in the transaction: a refused send counts nothing, and the counter stays locked shortly. */
  const countLink = async (query: Query, businessId: string) => {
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
  };

  const makeOnce = async (
    userId: string,
    at: { businessId: string; jobId: string; tokenHash: string },
    once: LinkOnce,
    first: (query: Query) => Promise<MadeLink>,
    again: "dispatch.send_link_again" | "dispatch.renew_link_again",
  ): Promise<Result<MadeLink, LinkRefusal>> => {
    // Beside the stored answer, which keeps only the id.
    const answer: { made?: MadeLink } = {};
    const keep = (made: MadeLink) => {
      answer.made = made;
      return { linkId: made.link.id };
    };
    const done = await onceAsCaller<{ linkId: string }, LinkRefusal>(
      db,
      userId,
      { businessId: at.businessId, ...once },
      {
        work: async (query) => keep(await first(query)),
        readAgain: async (query, stored) => {
          const { linkId } = storedAnswer.parse(stored);
          return keep(
            await make(query, `${again}($1, $2, $3, decode($4, 'hex'))`, [
              at.businessId,
              at.jobId,
              linkId,
              at.tokenHash,
            ]),
          );
        },
      },
    );
    if (!done.ok) return done;
    if (!answer.made) throw new Error("A made link has no answer");
    return ok(answer.made);
  };

  return {
    send: (userId, to, once) =>
      makeOnce(
        userId,
        to,
        once,
        async (query) => {
          const made = await make(
            query,
            "dispatch.send_link($1, $2, $3, $4, $5, $6::smallint, decode($7, 'hex'))",
            [
              to.businessId,
              to.jobId,
              to.techId ?? null,
              to.name ?? null,
              to.phone ?? null,
              to.techPercent,
              to.tokenHash,
            ],
          );
          await countLink(query, to.businessId);
          return made;
        },
        "dispatch.send_link_again",
      ),
    renew: (userId, link, once) =>
      makeOnce(
        userId,
        link,
        once,
        (query) =>
          make(query, "dispatch.renew_link($1, $2, $3, decode($4, 'hex'))", [
            link.businessId,
            link.jobId,
            link.linkId,
            link.tokenHash,
          ]),
        "dispatch.renew_link_again",
      ),
    list: async (userId, { businessId, jobId }) => {
      const answer = listAnswer.parse(
        await db.asCaller(userId, (query) =>
          answerOf(query, "dispatch.job_links_of($1, $2)", [businessId, jobId]),
        ),
      );
      return answer.outcome === "found" ? ok(answer.links) : err(answer.outcome);
    },
    stop: async (userId, { businessId, jobId, linkId }) => {
      const answer = stopAnswer.parse(
        await db.asCaller(userId, (query) =>
          answerOf(query, "dispatch.stop_link($1, $2, $3)", [businessId, jobId, linkId]),
        ),
      );
      return answer.outcome === "stopped" ? ok(answer.link) : err(answer.outcome);
    },
  };
}
