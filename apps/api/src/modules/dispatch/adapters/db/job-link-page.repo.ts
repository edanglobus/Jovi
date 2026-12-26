// Postgres side of JobLinkPageRepo: job_link_page and the presses of the page, all in dispatch
// (migrations 20261227120000 and 20261227160000). All run with no caller.
import { activeJobStatuses, type Cents, customFieldListSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import {
  type HeldJob,
  type JobLinkPageRepo,
  type LinkPageView,
  linkPageStates,
} from "../../application/ports";
import { factsFields, factsOf } from "./job-links.repo";

const heldJob = z
  .object({
    status: z.enum(activeJobStatuses),
    customer: z.object({ name: z.string(), phone: z.string() }),
    address: z.string(),
    notes: z.string().nullable(),
    fields: customFieldListSchema,
    quoted_price_cents: z.int().nullable(),
    tax_basis_points: z.int().nullable(),
    share_changed: z.boolean(),
  })
  .transform(
    ({
      quoted_price_cents: price,
      tax_basis_points: tax,
      share_changed: changed,
      ...job
    }): HeldJob => ({
      ...job,
      quotedPriceCents: price as Cents | null,
      taxBasisPoints: tax,
      shareChanged: changed,
    }),
  );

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
    job: heldJob.nullable(),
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
      job: a.job,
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
    move: (tokenHash, cookieHash, status) =>
      ask("dispatch.move_job_link(decode($1, 'hex'), decode($2, 'hex'), $3)", [
        tokenHash,
        cookieHash,
        status,
      ]),
    giveBack: (tokenHash, cookieHash, reason) =>
      ask("dispatch.give_back_job_link(decode($1, 'hex'), decode($2, 'hex'), $3)", [
        tokenHash,
        cookieHash,
        reason,
      ]),
  };
}
