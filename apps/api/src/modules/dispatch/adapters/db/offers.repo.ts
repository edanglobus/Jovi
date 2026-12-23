// Postgres side of OffersRepo and AvailabilityRepo: the dispatch functions (migrations
// 20261214002000, 20261214203000, 20261215010000, 20261215114000,
// 20261222210000, 20261223231000) and the event outbox (20261215065000).
import { offerSkipReasons, offerStates } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import { writeEvent } from "../../../../platform/outbox";
import { jobRow } from "../../../jobs";
import type { OffersSent } from "../../application/offers";
import type { AvailabilityRepo, OffersRepo, UnavailableRepo } from "../../application/ports";

const offerRow = z
  .object({ tech_id: z.uuid(), sent_at: utc, state: z.enum(offerStates) })
  .transform((o) => ({ techId: o.tech_id, sentAt: o.sent_at, state: o.state }));

const skippedRow = z
  .object({ tech_id: z.uuid(), reason: z.enum(offerSkipReasons) })
  .transform((s) => ({ techId: s.tech_id, reason: s.reason }));

const sendAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("sent"),
      job: jobRow,
      offers: z.array(offerRow),
      asked_tech_ids: z.array(z.uuid()),
      skipped: z.array(skippedRow),
    })
    .transform(({ asked_tech_ids, ...a }) => ({ ...a, askedTechIds: asked_tech_ids })),
  z
    .object({ outcome: z.literal("bad_techs"), tech_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, techIds: a.tech_ids })),
  z
    .object({ outcome: z.literal("unavailable"), tech_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, techIds: a.tech_ids })),
  z.object({ outcome: z.enum(["not_found", "not_open", "no_techs"]) }),
]);

const assignAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("assigned"), job: jobRow, tech_notified: z.boolean() })
    .transform((a) => ({ outcome: a.outcome, job: a.job, techNotified: a.tech_notified })),
  z
    .object({ outcome: z.literal("tech_busy"), busy_job_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, busyJobIds: a.busy_job_ids })),
  z.object({ outcome: z.enum(["not_found", "not_open", "bad_tech"]) }),
]);

const offerCard = z
  .object({
    job_id: z.uuid(),
    business_id: z.uuid(),
    job_type: z.object({ name: z.string(), icon: z.string() }),
    urgent: z.boolean(),
    scheduled_at: utc.nullable(),
    sent_at: utc,
    state: z.enum(offerStates),
    area: z.string().nullable(),
  })
  .transform((o) => ({
    jobId: o.job_id,
    businessId: o.business_id,
    jobType: o.job_type,
    urgent: o.urgent,
    scheduledAt: o.scheduled_at,
    sentAt: o.sent_at,
    state: o.state,
    area: o.area,
  }));

const viewAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), offer: offerCard }),
  z.object({ outcome: z.literal("not_found") }),
]);

const pointAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    point: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  }),
  z.object({ outcome: z.literal("not_found") }),
  z.object({ outcome: z.literal("rate_limited") }),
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
    // OffersSent goes to the outbox in the send's own transaction (B76): both commit or neither.
    send: (userId, businessId, jobId, techIds, only) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select dispatch.send_offers($1, $2, $3::uuid[], $4) as answer",
          [businessId, jobId, techIds, only],
        );
        const saved = sendAnswer.parse(row?.answer);
        if (saved.outcome === "sent") {
          const sent: OffersSent = {
            name: "OffersSent",
            businessId,
            occurredAt: new Date().toISOString(),
            payload: { jobId, sentBy: userId },
          };
          await writeEvent(query, sent);
        }
        return saved;
      }),
    assign: (userId, businessId, jobId, techId, allowOverlap) =>
      call(
        userId,
        "dispatch.assign_job($1, $2, $3, $4)",
        [businessId, jobId, techId, allowOverlap],
        assignAnswer,
      ),
    view: (userId, businessId, jobId) =>
      call(userId, "dispatch.offer_view($1, $2)", [businessId, jobId], viewAnswer),
    listOpen: (userId) => call(userId, "dispatch.my_open_offers()", [], z.array(offerCard)),
    point: (userId, businessId, jobId) =>
      call(userId, "dispatch.offer_point($1, $2)", [businessId, jobId], pointAnswer),
    accept: (userId, businessId, jobId) =>
      call(userId, "dispatch.accept_offer($1, $2)", [businessId, jobId], acceptAnswer),
    decline: (userId, businessId, jobId) =>
      call(userId, "dispatch.decline_offer($1, $2)", [businessId, jobId], declineAnswer),
  };
}

const availabilityAnswer = z
  .discriminatedUnion("outcome", [
    z.object({ outcome: z.literal("ok"), available: z.boolean() }),
    z.object({ outcome: z.literal("not_found") }),
  ])
  .transform((a) => (a.outcome === "ok" ? a.available : null));

export function createAvailabilityRepo(db: Db): AvailabilityRepo {
  const call = (userId: string, sql: string, params: unknown[]) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
      return availabilityAnswer.parse(row?.answer);
    });
  return {
    get: (userId, businessId) => call(userId, "dispatch.availability_of($1)", [businessId]),
    set: (userId, businessId, available) =>
      call(userId, "dispatch.set_availability($1, $2)", [businessId, available]),
  };
}

const unavailableAnswer = z
  .discriminatedUnion("outcome", [
    z.object({ outcome: z.literal("ok"), tech_ids: z.array(z.uuid()) }),
    z.object({ outcome: z.literal("not_found") }),
  ])
  .transform((a) => (a.outcome === "ok" ? a.tech_ids : null));

export function createUnavailableRepo(db: Db): UnavailableRepo {
  return {
    list: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select dispatch.unavailable_techs($1) as answer",
          [businessId],
        );
        return unavailableAnswer.parse(row?.answer);
      }),
  };
}
