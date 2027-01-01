// Postgres side of JobDetailRepo: jobs.job_detail (migrations 20261218203000,
// 20261218233300, 20261219163000, 20261219170000, 20261220203400, 20261220213000,
// 20261220230000, 20261222200000, 20261226190000, 20261227050000, 20261227080000).
import {
  customFieldListSchema,
  type JobDetail,
  jobNumberSchema,
  jobStatuses,
  leadSources,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { JobDetailRepo } from "../../application/ports";
import { notPaidRow } from "./job-search.repo";
import { nextTimeNoteRow } from "./next-time-notes.repo";
import { jobThanksRow } from "./thanks.repo";

/** messaging.receipt_facts (B717). messaging's receipt-asks.repo.ts reads it too: change both. */
const receiptRow = z
  .object({
    to: z.string().nullable(),
    invoiced: z.boolean(),
    asked_at: utc.nullable(),
    sent_at: utc.nullable(),
  })
  .transform((r) => ({
    to: r.to,
    invoiced: r.invoiced,
    askedAt: r.asked_at,
    sentAt: r.sent_at,
  }));

const importedRow = z
  .object({
    file_name: z.string(),
    sheet: z.string(),
    row: z.int(),
    imported_at: utc,
    day: z.iso.date(),
    customer_name: z.string().nullable(),
    address: z.string().nullable(),
    notes: z.string().nullable(),
    amount_cents: z.int(),
    parts_cents: z.int().nullable(),
    tech_pay_cents: z.int().nullable(),
    kept_cents: z.int().nullable(),
  })
  .transform((i) => ({
    fileName: i.file_name,
    sheet: i.sheet,
    row: i.row,
    importedAt: i.imported_at,
    day: i.day,
    customerName: i.customer_name,
    address: i.address,
    notes: i.notes,
    amountCents: i.amount_cents,
    partsCents: i.parts_cents,
    techPayCents: i.tech_pay_cents,
    keptCents: i.kept_cents,
  }));

const detailRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    number: jobNumberSchema,
    status: z.enum(jobStatuses),
    urgent: z.boolean(),
    scheduled_at: utc.nullable(),
    created_at: utc,
    lead_source: z.enum(leadSources).nullable(),
    job_type_id: z.uuid(),
    duration_minutes: z.int(),
    job_type: z.object({
      name: z.string(),
      icon: z.string(),
      price_min_cents: z.int().nullable(),
      price_max_cents: z.int().nullable(),
      duration_minutes: z.int(),
    }),
    tech_id: z.uuid().nullable(),
    tech_name: z.string().nullable(),
    quoted_price_cents: z.int().nullable(),
    tax_basis_points: z.int().nullable(),
    job_percent: z.int().nullable(),
    customer: z
      .object({
        id: z.uuid(),
        name: z.string().nullable(),
        phone: z.string(),
        address: z.string(),
        notes: z.string().nullable(),
      })
      .nullable(),
    // Left out by a database from before B855.
    imported: importedRow.nullish(),
    not_paid: notPaidRow,
    custom_field_list: customFieldListSchema,
    open_offers: z.array(
      z.object({ tech_id: z.uuid(), tech_name: z.string().nullable(), sent_at: utc }),
    ),
    declined_tech_ids: z.array(z.uuid()),
    given_back: z
      .object({ tech_name: z.string().nullable(), reason: z.string(), at: utc })
      .nullable(),
    customer_not_told: z.boolean(),
    receipt: receiptRow.nullable(),
    receipt_waits_until: utc.nullable(),
    receipt_failed_at: utc.nullable(),
    review_request_waits_until: utc.nullable(),
    timeline: z.array(
      z.object({
        from_status: z.enum(jobStatuses).nullable(),
        to_status: z.enum(jobStatuses),
        by_name: z.string().nullable(),
        at: utc,
      }),
    ),
  })
  .transform(
    (j): JobDetail => ({
      id: j.id,
      number: j.number,
      businessId: j.business_id,
      status: j.status,
      urgent: j.urgent,
      scheduledAt: j.scheduled_at,
      createdAt: j.created_at,
      leadSource: j.lead_source,
      jobTypeId: j.job_type_id,
      durationMinutes: j.duration_minutes,
      jobType: {
        name: j.job_type.name,
        icon: j.job_type.icon,
        priceMinCents: j.job_type.price_min_cents,
        priceMaxCents: j.job_type.price_max_cents,
        durationMinutes: j.job_type.duration_minutes,
      },
      techId: j.tech_id,
      techName: j.tech_name,
      quotedPriceCents: j.quoted_price_cents,
      taxBasisPoints: j.tax_basis_points,
      jobPercent: j.job_percent,
      customer: j.customer,
      imported: j.imported ?? null,
      notPaid: j.not_paid,
      customFieldList: j.custom_field_list,
      openOffers: j.open_offers.map((o) => ({
        techId: o.tech_id,
        techName: o.tech_name,
        sentAt: o.sent_at,
      })),
      declinedTechIds: j.declined_tech_ids,
      givenBack: j.given_back && {
        techName: j.given_back.tech_name,
        reason: j.given_back.reason,
        at: j.given_back.at,
      },
      customerNotTold: j.customer_not_told,
      receipt: j.receipt,
      receiptWaitsUntil: j.receipt_waits_until,
      receiptFailedAt: j.receipt_failed_at,
      reviewRequestWaitsUntil: j.review_request_waits_until,
      timeline: j.timeline.map((e) => ({
        fromStatus: e.from_status,
        toStatus: e.to_status,
        byName: e.by_name,
        at: e.at,
      })),
    }),
  );

const detailAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), job: detailRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

/** jobs.job_now (20270103040000, B902). */
const jobNowRow = z
  .object({ late_since: utc.nullable(), tech_phone: z.string().nullable() })
  .nullable()
  .transform((now) => ({
    lateSince: now?.late_since ?? null,
    techPhone: now?.tech_phone ?? null,
  }));

export function createJobDetailRepo(db: Db): JobDetailRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{
          answer: unknown;
          note: unknown;
          thanks: unknown;
          now: unknown;
          reason: string | null;
        }>(
          "select jobs.job_detail($1, $2) as answer, jobs.next_time_note($1, $2) as note, jobs.job_thanks($1, $2) as thanks, jobs.job_now($1, $2) as now, jobs.cancel_reason($1, $2) as reason",
          [businessId, jobId],
        );
        const answer = detailAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return answer;
        return {
          outcome: "found",
          job: {
            ...answer.job,
            nextTimeNote: nextTimeNoteRow.parse(row?.note ?? null),
            thanks: jobThanksRow.parse(row?.thanks ?? null),
            ...jobNowRow.parse(row?.now ?? null),
            cancelReason: row?.reason ?? null,
          },
        };
      }),
  };
}
