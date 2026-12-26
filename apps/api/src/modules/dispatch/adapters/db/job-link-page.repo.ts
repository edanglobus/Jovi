// Postgres side of JobLinkPageRepo: job_link_page, accept_job_link and decline_job_link of dispatch
// (migration 20261227120000). All run with no caller.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { type JobLinkPageRepo, type LinkPageView, linkPageStates } from "../../application/ports";
import { factsFields, factsOf } from "./job-links.repo";

const pageAnswer = z
  .object({
    state: z.enum(linkPageStates),
    business_id: z.uuid().nullable(),
    business: z.object({ name: z.string(), phone: z.string().nullable() }).nullable(),
    logo_id: z.uuid().nullable(),
    facts: factsFields
      .extend({
        duration_minutes: z.int(),
        tech_percent: z.int(),
        name: z.string().nullable(),
      })
      .transform((f) => ({
        ...factsOf(f),
        durationMinutes: f.duration_minutes,
        techPercent: f.tech_percent,
        name: f.name,
      }))
      .nullable(),
    was_taken: z.boolean(),
    tries_left: z.int().nullable(),
  })
  .transform(
    (a): LinkPageView => ({
      state: a.state,
      business:
        a.business && a.business_id
          ? { id: a.business_id, ...a.business, logoId: a.logo_id }
          : null,
      facts: a.facts,
      wasTaken: a.was_taken,
      triesLeft: a.tries_left,
    }),
  );

export function createJobLinkPageRepo(db: Db): JobLinkPageRepo {
  const ask = (sql: string, params: (string | null)[]) =>
    db.asSystem(async (query) => {
      const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
      return pageAnswer.parse(row?.answer);
    });
  return {
    show: (tokenHash, cookieHash) =>
      ask("dispatch.job_link_page(decode($1, 'hex'), decode($2, 'hex'))", [tokenHash, cookieHash]),
    accept: (tokenHash, cookieHash, digits) =>
      ask("dispatch.accept_job_link(decode($1, 'hex'), decode($2, 'hex'), $3)", [
        tokenHash,
        cookieHash,
        digits,
      ]),
    decline: (tokenHash) => ask("dispatch.decline_job_link(decode($1, 'hex'))", [tokenHash]),
  };
}
