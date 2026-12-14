// Postgres side of OffersRepo: the dispatch functions (migration 20261214002000).
import { offerStates } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { jobRow } from "../../../jobs";
import type { OffersRepo } from "../../application/ports";

// Postgres writes "2026-12-14 00:20:00.123456+00"-style times; the API answers ISO UTC.
const utc = z.string().transform((value) => new Date(value).toISOString());

const offerRow = z
  .object({ tech_id: z.uuid(), sent_at: utc })
  .transform((o) => ({ techId: o.tech_id, sentAt: o.sent_at }));

const sendAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("sent"), job: jobRow, offers: z.array(offerRow) }),
  z
    .object({ outcome: z.literal("bad_techs"), tech_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, techIds: a.tech_ids })),
  z.object({ outcome: z.enum(["not_found", "not_open"]) }),
]);

const assignAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("assigned"), job: jobRow }),
  z.object({ outcome: z.enum(["not_found", "not_open", "bad_tech"]) }),
]);

const viewAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    offer: z
      .object({
        job_id: z.uuid(),
        business_id: z.uuid(),
        job_type: z.object({ name: z.string(), icon: z.string() }),
        urgent: z.boolean(),
        scheduled_at: utc.nullable(),
        sent_at: utc,
        state: z.enum(offerStates),
      })
      .transform((o) => ({
        jobId: o.job_id,
        businessId: o.business_id,
        jobType: o.job_type,
        urgent: o.urgent,
        scheduledAt: o.scheduled_at,
        sentAt: o.sent_at,
        state: o.state,
      })),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const acceptAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("accepted"),
    job: jobRow,
    customer: z.object({ name: z.string().nullable(), phone: z.string() }),
  }),
  z.object({ outcome: z.enum(["taken", "not_found"]) }),
]);

const declineAnswer = z.object({ outcome: z.enum(["declined", "answered", "not_found"]) });

export function createOffersRepo(db: Db): OffersRepo {
  const call = <T>(userId: string, sql: string, params: unknown[], answer: z.ZodType<T>) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
      return answer.parse(row?.answer);
    });
  return {
    send: (userId, businessId, jobId, techIds) =>
      call(
        userId,
        "dispatch.send_offers($1, $2, $3::uuid[])",
        [businessId, jobId, techIds],
        sendAnswer,
      ),
    assign: (userId, businessId, jobId, techId) =>
      call(userId, "dispatch.assign_job($1, $2, $3)", [businessId, jobId, techId], assignAnswer),
    view: (userId, businessId, jobId) =>
      call(userId, "dispatch.offer_view($1, $2)", [businessId, jobId], viewAnswer),
    accept: (userId, businessId, jobId) =>
      call(userId, "dispatch.accept_offer($1, $2)", [businessId, jobId], acceptAnswer),
    decline: (userId, businessId, jobId) =>
      call(userId, "dispatch.decline_offer($1, $2)", [businessId, jobId], declineAnswer),
  };
}
