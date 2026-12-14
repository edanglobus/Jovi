// Jobs routes and shapes. Job types belong to the jobs module (architecture.md).
// Create job spec: agent-os/specs/2026-12-13-2230-create-job
import { z } from "zod";
import { phoneSchema } from "../phone";
import { fieldDefinitionSchema } from "../trade-packs";
import { customerSchema } from "./customers";
import { defineRoute } from "./route";

export const jobTypeSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  icon: z.string(),
  durationMinutes: z.int(),
  priceMinCents: z.int().nullable(),
  priceMaxCents: z.int().nullable(),
  fields: z.array(fieldDefinitionSchema),
});

export type JobType = z.infer<typeof jobTypeSchema>;

/** Glossary statuses, in order. A job starts as new. */
export const jobStatuses = [
  "new",
  "offered",
  "accepted",
  "on_the_way",
  "arrived",
  "done",
  "canceled",
] as const;
export type JobStatus = (typeof jobStatuses)[number];

export const leadSources = ["google", "yelp", "repeat", "referral", "other"] as const;
export type LeadSource = (typeof leadSources)[number];

/** A custom field value: text, number or yes/no, as the job type's field says. */
export const customFieldValueSchema = z.union([z.string().max(200), z.number(), z.boolean()]);
export const customFieldsSchema = z.record(z.string(), customFieldValueSchema);
export type CustomFields = z.infer<typeof customFieldsSchema>;

export const jobSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  customerId: z.uuid(),
  jobTypeId: z.uuid(),
  status: z.enum(jobStatuses),
  techId: z.uuid().nullable().describe("Who the job was given to; null until accepted or assigned"),
  address: z.string(),
  scheduledAt: z.iso.datetime().nullable().describe("UTC; null = now"),
  urgent: z.boolean(),
  quotedPriceCents: z.int().nullable(),
  leadSource: z.enum(leadSources).nullable(),
  notes: z.string().nullable(),
  customFields: customFieldsSchema,
  createdAt: z.iso.datetime(),
  stuck: z.boolean().describe("On the way for more than 60 minutes (F3)"),
});

export type Job = z.infer<typeof jobSchema>;

export const createJob = defineRoute({
  id: "createJob",
  method: "post",
  path: "/v1/jobs",
  tag: "jobs",
  summary:
    "Create a job (status new) and save its customer by phone. Sending the same id again answers the saved job",
  access: "job.create",
  body: z.object({
    id: z.uuid().describe("Made on the device (UUIDv7), so a retry is safe"),
    businessId: z.uuid(),
    phone: phoneSchema.describe("Typed any way; saved as E.164"),
    customerName: z.string().trim().min(1).max(80).optional(),
    address: z.string().trim().min(1).max(300),
    jobTypeId: z.uuid(),
    scheduledAt: z.iso.datetime().optional().describe("UTC; leave out for now"),
    urgent: z.boolean().default(false),
    quotedPriceCents: z.int().min(0).optional().describe("Cents"),
    leadSource: z.enum(leadSources).optional(),
    notes: z.string().trim().min(1).max(1000).optional(),
    customFields: customFieldsSchema.default({}).describe("Keys from the job type's fields"),
    allowOpenJob: z
      .boolean()
      .default(false)
      .describe("Send true after the owner saw the open job warning"),
  }),
  response: {
    status: 201,
    schema: z.object({
      job: jobSchema,
      customer: customerSchema.nullable().describe("null when the caller may not see customers"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is missing or wrong, a custom field breaks its job type (path customFields.<key>), or the job type is not in the business (path jobTypeId)",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    {
      status: 409,
      code: "open_job_exists",
      when: "The phone has an open job and allowOpenJob is not true. details lists each open job (path openJobIds, message = job id) when the caller may see all jobs",
    },
    { status: 409, code: "job_id_taken", when: "Another job, not the caller's own, has this id" },
  ],
});

/** The statuses the person doing a job sends. done and canceled come with close (B16). */
export const movableStatuses = ["on_the_way", "arrived"] as const;
export type MovableStatus = (typeof movableStatuses)[number];

/** Where the phone was at a status change. Optional: only if the tech allows location. */
export const statusPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(100_000).optional(),
});

export type StatusPoint = z.infer<typeof statusPointSchema>;

// Spec: agent-os/specs/2026-12-14-0300-job-status
export const moveJobStatus = defineRoute({
  id: "moveJobStatus",
  method: "post",
  path: "/v1/jobs/{jobId}/status",
  tag: "jobs",
  summary:
    "Move your own job on the way or arrived, in legal order. Sending its current status again answers the job. Someone who sees every job but is not doing this one gets 403 permission_denied",
  access: "job.update_status",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    status: z.enum(movableStatuses),
    location: statusPointSchema.optional().describe("The phone's GPS point, if allowed"),
  }),
  response: { status: 200, schema: z.object({ job: jobSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job they can see",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job can't move to this status from its current one",
    },
  ],
});

export const jobRoutes = [createJob, moveJobStatus] as const;
