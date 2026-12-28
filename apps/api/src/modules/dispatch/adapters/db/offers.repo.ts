// Postgres side of OffersRepo and AvailabilityRepo: the dispatch functions (migrations
// 20261214002000, 20261214203000, 20261215010000, 20261215114000,
// 20261222210000, 20261223231000, 20261227020000, 20270103020000) and the event outbox (20261215065000).
import { type OfferFilter, offerSkipReasons, offerStates } from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime as utc } from "../../../../platform/db";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import { writeEvent } from "../../../../platform/outbox";
import { jobRow, openMoneyOf, openMoneyRow } from "../../../jobs";
import type { OffersSent } from "../../application/offers";
import type {
  AvailabilityRepo,
  OffersRepo,
  SendOnce,
  SendOutcome,
  UnavailableRepo,
} from "../../application/ports";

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

/** Kept with the key: ids and reasons only. A repeat reads the job and offers again (B407). */
const storedSend = z.object({
  asked: z.array(z.uuid()),
  skipped: z.array(z.object({ tech_id: z.uuid(), reason: z.enum(offerSkipReasons) })),
});

const assignAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("assigned"), job: jobRow, tech_notified: z.boolean() })
    .transform((a) => ({ outcome: a.outcome, job: a.job, techNotified: a.tech_notified })),
  z
    .object({ outcome: z.literal("tech_busy"), busy_job_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, busyJobIds: a.busy_job_ids })),
  z.object({ outcome: z.enum(["not_found", "not_open", "bad_tech"]) }),
]);

const offerMoney = openMoneyRow
  .extend({
    price_cents: z.int().nullable(),
    usual: z.object({ from_cents: z.int(), to_cents: z.int() }).nullable(),
  })
  .transform((m) => ({
    ...openMoneyOf(m),
    usual: m.usual && { fromCents: m.usual.from_cents, toCents: m.usual.to_cents },
  }));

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
    // Left out by a database from before B898.
    money: offerMoney.nullable().default(null),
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
    money: o.money,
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

const undoAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("undone"), offer: offerCard }),
  z.object({ outcome: z.enum(["too_late", "not_found"]) }),
]);

const declineAnswer = z.object({ outcome: z.enum(["declined", "answered", "not_found"]) });

interface SendTo {
  userId: string;
  businessId: string;
  jobId: string;
  techIds: string[] | null;
}

/** OffersSent goes to the outbox in the send's own transaction (B76): both commit or neither. */
async function sendNow(
  query: Query,
  { userId, businessId, jobId, techIds, only }: SendTo & { only: OfferFilter | null },
): Promise<SendOutcome> {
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
}

/** One send per key (B698): a repeat writes nothing, so nobody is pushed again. */
async function sendOnce(
  db: Db,
  { userId, businessId, jobId, techIds }: SendTo,
  once: SendOnce,
  work: (query: Query) => Promise<SendOutcome>,
): Promise<SendOutcome> {
  // Beside the stored answer, which keeps only ids; a refusal rolls the key back.
  let answer: SendOutcome | undefined;
  const keep = (saved: SendOutcome) => {
    answer = saved;
    if (saved.outcome !== "sent") throw new Refused(saved.outcome);
    return {
      asked: saved.askedTechIds,
      skipped: saved.skipped.map((s) => ({ tech_id: s.techId, reason: s.reason })),
    };
  };
  const done = await onceAsCaller<z.infer<typeof storedSend>>(
    db,
    userId,
    { businessId, ...once },
    {
      work: async (query) => keep(await work(query)),
      readAgain: async (query, stored) => {
        const { asked, skipped } = storedSend.parse(stored);
        const [row] = await query<{ answer: unknown }>(
          "select dispatch.send_offers_again($1, $2, $3::uuid[], $4::uuid[], $5::text::jsonb) as answer",
          [businessId, jobId, techIds, asked, JSON.stringify(skipped)],
        );
        return keep(sendAnswer.parse(row?.answer));
      },
    },
  );
  if (answer) return answer;
  if (done.ok) throw new Error("A send has no answer");
  return { outcome: done.error === "idempotency_key_reused" ? done.error : "not_found" };
}

export function createOffersRepo(db: Db): OffersRepo {
  const call = <T>(userId: string, sql: string, params: unknown[], answer: z.ZodType<T>) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, params);
      return answer.parse(row?.answer);
    });
  return {
    send: async (userId, businessId, jobId, techIds, only, once) => {
      const work = (query: Query) => sendNow(query, { userId, businessId, jobId, techIds, only });
      if (!once) return db.asCaller(userId, work);
      return sendOnce(db, { userId, businessId, jobId, techIds }, once, work);
    },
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
    undoAccept: (userId, businessId, jobId) =>
      call(userId, "dispatch.undo_accept($1, $2)", [businessId, jobId], undoAnswer),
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
