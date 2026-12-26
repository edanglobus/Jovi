// Postgres side of JobsRepo: jobs.create_job (latest 20261219190000) and jobs.job_type_for_job,
// then jobs.save_place and jobs.save_customer_email (B124).
import {
  type AddressPlace,
  type Customer,
  fieldDefinitionSchema,
  type Job,
  jobNumberSchema,
  jobStatuses,
  leadSources,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime as utc } from "../../../../platform/db";
import type { Logger } from "../../../../platform/logger";
import { customerRow } from "../../../customers";
import type { JobsRepo, NewJobRefusal, NewJobRow } from "../../application/ports";

/** A jobs.job_answer row as the API answers it. Dispatch reads jobs through this too. */
export const jobRow = z
  .object({
    id: z.uuid(),
    number: jobNumberSchema,
    business_id: z.uuid(),
    customer_id: z.uuid(),
    job_type_id: z.uuid(),
    status: z.enum(jobStatuses),
    tech_id: z.uuid().nullable(),
    address: z.string(),
    scheduled_at: utc.nullable(),
    urgent: z.boolean(),
    quoted_price_cents: z.int().nullable(),
    tax_basis_points: z.int().nullable(),
    lead_source: z.enum(leadSources).nullable(),
    notes: z.string().nullable(),
    custom_fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
    created_at: utc,
    stuck: z.boolean(),
    duration_minutes: z.int(),
  })
  .transform(
    (j): Job => ({
      id: j.id,
      number: j.number,
      businessId: j.business_id,
      customerId: j.customer_id,
      jobTypeId: j.job_type_id,
      status: j.status,
      techId: j.tech_id,
      address: j.address,
      scheduledAt: j.scheduled_at,
      urgent: j.urgent,
      quotedPriceCents: j.quoted_price_cents,
      taxBasisPoints: j.tax_basis_points,
      leadSource: j.lead_source,
      notes: j.notes,
      customFields: j.custom_fields,
      createdAt: j.created_at,
      stuck: j.stuck,
      durationMinutes: j.duration_minutes,
    }),
  );

/** Why jobs.create_job or jobs.add_own_job did not save. */
export const newJobRefusals = [
  z
    .object({ outcome: z.literal("open_job_exists"), open_job_ids: z.array(z.uuid()) })
    .transform((a): NewJobRefusal => ({ outcome: a.outcome, openJobIds: a.open_job_ids })),
  z.object({ outcome: z.enum(["id_taken", "unknown_job_type", "scheduled_in_past"]) }),
] as const;

const createAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.enum(["created", "existing"]),
    job: jobRow,
    customer: customerRow.nullable(),
  }),
  ...newJobRefusals,
]);

const typeAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), fields: z.array(fieldDefinitionSchema) }),
  z.object({ outcome: z.literal("not_found") }),
]);

/** A place as the database takes it, or null. */
export const placeJson = (place: AddressPlace | null | undefined) =>
  place
    ? JSON.stringify({
        city: place.city,
        postal_code: place.postalCode,
        lat: place.lat,
        lng: place.lng,
      })
    : null;

const saveAnswer = z.object({ outcome: z.literal("saved") });

// The customer only for someone with customer.view; not_found should never come (see below).
const emailAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("saved"), customer: customerRow.optional() }),
  z.object({ outcome: z.literal("not_found") }),
]);

/**
 * Saves the customer's email on the job's customer (jobs.save_customer_email, B124) in the
 * caller's open transaction, after the job is saved or closed. Answers the saved customer, or
 * null when the caller may not see customers or nothing was saved.
 */
export async function saveCustomerEmail(
  query: Query,
  logger: Pick<Logger, "warn">,
  businessId: string,
  jobId: string,
  email: string,
): Promise<Customer | null> {
  const [row] = await query<{ answer: unknown }>(
    "select jobs.save_customer_email($1, $2, $3) as answer",
    [businessId, jobId, email],
  );
  const answer = emailAnswer.parse(row?.answer);
  if (answer.outcome === "not_found") {
    // Unreachable: the job was created or closed in this same transaction, so the job and its
    // customer are live. If it ever comes, the email is optional: keep the job, never fail it.
    logger.warn("customer email not saved: job or customer not found", { businessId, jobId });
    return null;
  }
  return answer.customer ?? null;
}

/**
 * Saves or clears a job's place (jobs.save_place, migration 20261215114000), in the caller's open
 * transaction right after the job is saved. Anything but saved ends the transaction.
 */
export async function savePlace(
  query: Query,
  businessId: string,
  jobId: string,
  place: AddressPlace | null,
): Promise<void> {
  const [row] = await query<{ answer: unknown }>(
    "select jobs.save_place($1, $2, $3::text::jsonb) as answer",
    [businessId, jobId, placeJson(place)],
  );
  saveAnswer.parse(row?.answer);
}

/** jobs.create_job's arguments, in order. Left out: null. */
const createParams = (job: NewJobRow) => [
  job.id,
  job.businessId,
  job.phone,
  job.customerName ?? null,
  job.address,
  job.jobTypeId,
  job.scheduledAt ?? null,
  job.urgent,
  job.quotedPriceCents ?? null,
  job.leadSource ?? null,
  job.notes ?? null,
  JSON.stringify(job.customFields),
  job.allowOpenJob,
  // Left out: the database takes the job type's length.
  job.durationMinutes ?? null,
  job.taxBasisPoints ?? null,
];

export function createJobsRepo(db: Db, logger: Pick<Logger, "warn">): JobsRepo {
  return {
    jobTypeFields: (userId, businessId, jobTypeId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.job_type_for_job($1, $2) as answer",
          [businessId, jobTypeId],
        );
        const answer = typeAnswer.parse(row?.answer);
        return answer.outcome === "found" ? answer.fields : null;
      }),
    jobTypeFieldsForEdit: (userId, businessId, jobId, jobTypeId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.job_type_for_edit($1, $2, $3) as answer",
          [businessId, jobId, jobTypeId],
        );
        const answer = typeAnswer.parse(row?.answer);
        return answer.outcome === "found" ? answer.fields : null;
      }),
    create: (userId, job) =>
      db.asCaller(userId, async (query) => {
        // Sent as text: a string bound to a jsonb param is read as one JSON string, not an object.
        const [row] = await query<{ answer: unknown }>(
          `select jobs.create_job($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::text::jsonb, $13, $14, $15)
             as answer`,
          createParams(job),
        );
        const answer = createAnswer.parse(row?.answer);
        // Only a new job: a replay (existing) must not overwrite a place edited since.
        if (answer.outcome === "created" && job.place) {
          await savePlace(query, job.businessId, job.id, job.place);
        }
        // Same rule as the place: a replay keeps the email saved since.
        if (answer.outcome === "created" && job.customerEmail) {
          const customer = await saveCustomerEmail(
            query,
            logger,
            job.businessId,
            job.id,
            job.customerEmail,
          );
          // null stays null: the caller may not see customers.
          return { ...answer, customer: answer.customer && (customer ?? answer.customer) };
        }
        return answer;
      }),
  };
}
