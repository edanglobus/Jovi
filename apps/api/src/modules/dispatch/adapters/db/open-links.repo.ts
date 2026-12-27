// Postgres side of OpenLinksRepo: the owner's doors of a link for anyone, all in dispatch (migration
// 20261230130000). What people typed is never logged or stored with a key.
import { err, type JobAsk, ok, openLinkStates } from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { Refused } from "../../../../platform/idempotency";
import type { RateLimits } from "../../../../platform/rate-limit";
import {
  type MadeOpen,
  type OpenLinkRefusal,
  type OpenLinksRepo,
  openLinkRefusals,
  type StoppedOpenLink,
} from "../../application/ports";
import { factsRow } from "./job-links.repo";
import { linkMaker } from "./link-maker";

const linkFields = z.object({
  id: z.uuid(),
  state: z.enum(openLinkStates),
  made_at: utcTime,
  ends_at: utcTime,
  ended_at: utcTime.nullable(),
});
const linkOf = (l: z.output<typeof linkFields>): StoppedOpenLink => ({
  id: l.id,
  state: l.state,
  madeAt: l.made_at,
  endsAt: l.ends_at,
  endedAt: l.ended_at,
});
const stoppedRow = linkFields.transform(linkOf);
const linkRow = linkFields
  .extend({ tech_percent: z.int() })
  .transform((l) => ({ ...linkOf(l), techPercent: l.tech_percent }));
const askRow = z
  .object({
    id: z.uuid(),
    name: z.string(),
    phone: z.string(),
    asked_at: utcTime,
    who: z.enum(["new", "saved", "member"]),
    saved_name: z.string().nullable(),
    jobs: z.int(),
  })
  .transform(
    ({ asked_at: askedAt, saved_name: savedName, ...ask }): JobAsk => ({
      ...ask,
      askedAt,
      savedName,
    }),
  );

const refusal = z.object({ outcome: z.enum(openLinkRefusals) });
const madeAnswer = z.union([
  z.object({ outcome: z.literal("made"), link: linkRow, facts: factsRow }),
  refusal,
]);
const stopAnswer = z.union([
  z.object({ outcome: z.literal("stopped"), link: stoppedRow }),
  refusal,
]);
const asksAnswer = z.union([
  z.object({ outcome: z.literal("found"), link: linkRow.nullable(), asks: z.array(askRow) }),
  refusal,
]);
const removeAnswer = z.union([z.object({ outcome: z.literal("removed") }), refusal]);

export function createOpenLinksRepo(db: Db, rateLimits: RateLimits): OpenLinksRepo {
  const { countLink, makeOnce } = linkMaker(db, rateLimits);
  const answerOf = async (query: Query, sql: string, params: unknown[]) =>
    (await query<{ answer: unknown }>(`select ${sql} as answer`, params))[0]?.answer;
  const askAs = (userId: string, sql: string, params: unknown[]) =>
    db.asCaller(userId, (query) => answerOf(query, sql, params));

  const make = async (query: Query, sql: string, params: unknown[]): Promise<MadeOpen> => {
    const answer = madeAnswer.parse(await answerOf(query, sql, params));
    if (answer.outcome !== "made") throw new Refused(answer.outcome);
    return { link: answer.link, facts: answer.facts };
  };

  return {
    make: (userId, { businessId, jobId, techPercent, tokenHash }, once) =>
      makeOnce<MadeOpen, OpenLinkRefusal>(userId, { businessId }, once, {
        first: async (query) => {
          const made = await make(
            query,
            "dispatch.make_open_link($1, $2, $3::smallint, decode($4, 'hex'))",
            [businessId, jobId, techPercent, tokenHash],
          );
          await countLink(query, businessId);
          return made;
        },
        again: (query, linkId) =>
          make(query, "dispatch.make_open_link_again($1, $2, $3, decode($4, 'hex'))", [
            businessId,
            jobId,
            linkId,
            tokenHash,
          ]),
      }),
    stop: async (userId, { businessId, jobId }) => {
      const answer = stopAnswer.parse(
        await askAs(userId, "dispatch.stop_open_link($1, $2)", [businessId, jobId]),
      );
      return answer.outcome === "stopped" ? ok(answer.link) : err(answer.outcome);
    },
    asks: async (userId, { businessId, jobId }) => {
      const answer = asksAnswer.parse(
        await askAs(userId, "dispatch.job_asks($1, $2)", [businessId, jobId]),
      );
      return answer.outcome === "found"
        ? ok({ openLink: answer.link, asks: answer.asks })
        : err(answer.outcome);
    },
    remove: async (userId, { businessId, jobId, askId }) => {
      const answer = removeAnswer.parse(
        await askAs(userId, "dispatch.remove_ask($1, $2, $3)", [businessId, jobId, askId]),
      );
      return answer.outcome === "removed" ? ok(null) : err(answer.outcome);
    },
  };
}
