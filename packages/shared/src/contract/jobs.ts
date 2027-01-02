// Jobs routes and shapes. Job types belong to the jobs module (architecture.md).
// Create job spec: agent-os/specs/2026-12-13-2230-create-job
import { z } from "zod";
import {
  MAX_CALENDAR_DAYS,
  MAX_CLOSE_CENTS,
  MAX_PART_NAME,
  UNDO_ADD_SECONDS,
  UNDO_ADD_TAKEN_SECONDS,
} from "../constants/limits";
import { addressSearchOffError, featureOffError } from "../paid-features";
import { phoneSchema } from "../phone";
import { fieldDefinitionSchema, fieldTypes, jobTypeIcons, keySchema } from "../trade-packs";
import { customerEmailSchema, customerSchema, workContactSchema } from "./customers";
import { estimateLimits, taxBasisPoints } from "./estimates";
import { passedJobRefusal } from "./passed-job-refusal";
import { receiptSchema } from "./receipts";
import { defineRoute, pageOf, pageQuerySchema } from "./route";
import { MAX_SAVED_FILTERS } from "./saved-filters";
import { cleanLine, linesInput, searchInput } from "./text-inputs";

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

/** Most job types one business may hold; the list route answers them all, unpaged. */
export const MAX_JOB_TYPES = 200;

// Spec: agent-os/specs/2026-12-14-1150-create-job-screen
export const listJobTypes = defineRoute({
  id: "listJobTypes",
  method: "get",
  path: "/v1/job-types",
  tag: "jobs",
  summary:
    "A business's live job types in pack order, with their custom fields. Any member may read them",
  access: "signed_in",
  revalidate: "private, no-cache",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ jobTypes: z.array(jobTypeSchema).max(MAX_JOB_TYPES) }),
  },
  errors: [{ status: 404, code: "not_found", when: "The caller is not in the business" }],
});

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

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B524)
// The text a job takes in, one piece per field so createJob, addOwnJob and editJob can't differ.
// Answers keep the schemas above: a job saved with a tab before this must still be read.
const nameInput = cleanLine(z.string().trim().min(1).max(80));
const addressInput = cleanLine(z.string().trim().min(1).max(300));
const notesInput = linesInput(1000);
const customFieldsInput = z.record(
  z.string(),
  z.union([cleanLine(z.string().max(200)), z.number(), z.boolean()]),
);

// Spec: agent-os/specs/2026-12-22-1803-job-custom-fields (B367)
/** A job's filled custom fields with their labels, ready to show. */
export const customFieldListSchema = z
  .array(z.object({ key: z.string(), label: z.string(), value: customFieldValueSchema }))
  .describe("Only the filled fields, in the job type's order; labels of the job's own type row");
export type CustomFieldList = z.infer<typeof customFieldListSchema>;

// Spec: agent-os/specs/2026-12-15-0552-job-number
/** The first job number of every business (issue #150). */
export const JOB_NUMBER_START = 1001;
export const jobNumberSchema = z
  .int()
  .min(JOB_NUMBER_START)
  .describe("Running number per business, shown as #1042; not the job id");

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (B718)
/** A job's saved tax rate. Optional in every answer: an API from before B718 leaves it out. */
const savedTaxRate = z
  .int()
  .nullable()
  .optional()
  .describe("Tax on top of the price, in basis points: 825 is 8.25%; null: nobody set one");
/** A done job's tax next to its `amountCents`, in a list row. Left out by an API from before B721. */
export const listedTax = z.int().min(0).nullable().optional();

/** The tax on a done job's amount. Left out by an API from before B718. */
export const taxOnAmount = {
  taxBasisPoints: savedTaxRate,
  taxCents: z.int().optional().describe("The tax on top of amountCents; 0 without a rate"),
  totalCents: z.int().optional().describe("What the customer paid: amountCents and the tax"),
};

// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185: number on every job answer)
export const jobSchema = z.object({
  id: z.uuid(),
  number: jobNumberSchema,
  businessId: z.uuid(),
  customerId: z
    .uuid()
    .describe(
      "All zeros for a tech on a job they added: the real id would tell whether the business knew the customer (B435)",
    ),
  jobTypeId: z.uuid(),
  status: z.enum(jobStatuses),
  techId: z.uuid().nullable().describe("Who the job was given to; null until accepted or assigned"),
  address: z.string(),
  scheduledAt: z.iso.datetime().nullable().describe("UTC; null = now"),
  urgent: z.boolean(),
  quotedPriceCents: z.int().nullable().describe("Cents, before tax"),
  taxBasisPoints: savedTaxRate,
  leadSource: z.enum(leadSources).nullable(),
  notes: z.string().nullable(),
  customFields: customFieldsSchema,
  createdAt: z.iso.datetime(),
  stuck: z.boolean().describe("On the way for more than 60 minutes (F3)"),
  durationMinutes: z.int().describe("Minutes; starts from the job type"),
});

export type Job = z.infer<typeof jobSchema>;

/**
 * Upper limit for a quoted price, same as a close amount: a typo above it. createJob and editJob
 * share it; without it a price past the database integer fails the save with a 500.
 */
export const MAX_QUOTED_PRICE_CENTS = MAX_CLOSE_CENTS;
const quotedPriceCents = z.int().min(0).max(MAX_QUOTED_PRICE_CENTS);

// Spec: agent-os/specs/2026-12-19-0530-per-job-length (B143)
/** A job's length in whole minutes, same range as a job type's (F11 `estimated_duration`). */
export const jobLengthMinutesSchema = z.int().min(5).max(1440);

/**
 * How far in the past createJob still takes scheduledAt, against the database clock (B160).
 * Covers a phone clock a little off and the time from picking to the save landing.
 */
export const SCHEDULED_AT_GRACE_MINUTES = 5;
/** The details path and message of the 400 for a scheduledAt too far in the past. */
export const scheduledInPast = {
  path: "scheduledAt",
  message: "Pick a time later than now",
} as const;

// Spec: agent-os/specs/2026-12-15-1140-offer-area
/** The picked address's city, ZIP and point (from resolveAddress). Never sent to a tech. */
export const addressPlaceSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  city: z.string().trim().min(1).max(100).nullable(),
  postalCode: z.string().trim().min(1).max(20).nullable(),
});

export type AddressPlace = z.infer<typeof addressPlaceSchema>;

// Spec: agent-os/specs/2026-12-15-1740-new-job-picked-place (B207)
/** A Places id from suggestAddresses. The API looks it up itself; the phone never sends a point. */
export const placeIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,300}$/);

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
    customerName: nameInput.optional(),
    customerEmail: customerEmailSchema
      .optional()
      .describe("Saved on the customer; leave out to keep the saved one"),
    address: addressInput,
    jobTypeId: z.uuid(),
    scheduledAt: z.iso
      .datetime()
      .optional()
      .describe(
        `UTC; leave out for now. More than ${SCHEDULED_AT_GRACE_MINUTES} minutes in the past is refused`,
      ),
    urgent: z.boolean().default(false),
    durationMinutes: jobLengthMinutesSchema
      .optional()
      .describe("Minutes; leave out for the job type's length"),
    quotedPriceCents: quotedPriceCents.optional().describe("Cents, before tax"),
    taxBasisPoints: taxBasisPoints
      .optional()
      .describe("Tax on top of the price: 825 is 8.25%; leave out when not known yet"),
    leadSource: z.enum(leadSources).optional(),
    notes: notesInput.min(1).optional(),
    customFields: customFieldsInput.default({}).describe("Keys from the job type's fields"),
    placeId: placeIdSchema
      .optional()
      .describe(
        "The picked suggestion's placeId. The API looks up its city, ZIP and point for the offer's area; if that fails the job still saves with no place",
      ),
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
      when: "A field is missing or wrong, a text has a control character (notes may have tabs and line breaks) or half a surrogate pair, a custom field breaks its job type (path customFields.<key>), or the job type is not in the business (path jobTypeId), or scheduledAt is more than 5 minutes (SCHEDULED_AT_GRACE_MINUTES) in the past (path scheduledAt), or customerEmail is not an email (path customerEmail). Sending the same id again answers the saved job, never this",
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

// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job (B435)
/**
 * A job as the tech who added it gets it back. No customerId: the same id on two jobs would tell
 * the tech that the business already knew the customer.
 */
export const ownJobSchema = jobSchema.omit({ customerId: true });
export type OwnJob = z.infer<typeof ownJobSchema>;

export const addOwnJob = defineRoute({
  id: "addOwnJob",
  method: "post",
  path: "/v1/own-jobs",
  tag: "jobs",
  summary:
    "A tech adds a job for a business they work for. It is theirs at once (accepted), with their usual split. The answer is the same whether or not the business knows the customer. Sending the same id again answers the saved job",
  access: "job.add_own",
  body: createJob.body
    // The owner's to set, and not on the tech's form.
    .omit({ leadSource: true, urgent: true, durationMinutes: true })
    .extend({
      customerName: nameInput
        .optional()
        .describe("Kept on the job; fills the business's customer only where it has no name"),
      customerEmail: customerEmailSchema
        .optional()
        .describe("Kept on the job; fills the business's customer only where it has no email"),
      allowOpenJob: z
        .boolean()
        .default(false)
        .describe("Send true after the tech saw the warning about their own open job"),
    }),
  response: { status: 201, schema: z.object({ job: ownJobSchema }) },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "As createJob: a field is missing or wrong, a text has a control character (notes may have tabs and line breaks) or half a surrogate pair, a custom field breaks its job type (path customFields.<key>), the job type is not in the business (path jobTypeId), or scheduledAt is too far in the past (path scheduledAt). Sending the same id again answers the saved job, never this",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    {
      status: 409,
      code: "open_job_exists",
      when: "The caller holds an open job for this phone in this business and allowOpenJob is not true. details lists each one (path openJobIds, message = job id). An open job the caller does not hold is never told",
    },
    {
      status: 409,
      code: "job_id_taken",
      when: "Another job has this id, or the caller added it and it is not theirs any more (undone, given back or given to someone else)",
    },
  ],
});

export const undoOwnJob = defineRoute({
  id: "undoOwnJob",
  method: "post",
  path: "/v1/own-jobs/{jobId}/undo",
  tag: "jobs",
  summary: `Undo a job the caller just added: it is gone and the owner never gets a notice. The app offers it for ${UNDO_ADD_SECONDS} seconds; the API takes it until ${UNDO_ADD_TAKEN_SECONDS} seconds after the save. A repeat answers the same`,
  access: "job.add_own",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({ businessId: z.uuid() }),
  // Nothing about the customer: it must not tell whether the business knew them before.
  response: { status: 200, schema: z.object({ jobId: z.uuid() }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or did not add this job as a tech",
    },
    {
      status: 409,
      code: "undo_too_late",
      when: `More than ${UNDO_ADD_TAKEN_SECONDS} seconds passed, the job is not theirs and accepted any more, or it has an estimate or invoice`,
    },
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

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535),
// agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
/** The tech a move, a file, a close or its preview was made for. Lower case, as the database answers ids. */
export const seenTechId = z
  .uuid()
  .toLowerCase()
  .optional()
  .describe(
    "The job's tech the person saw. Always send it; without it (older apps) it counts for the job's tech of now, unchecked",
  );
/** 409 of the routes that take `seenTechId`, when the sent `techId` is not the job's tech now. */
export const jobTechChanged = {
  status: 409,
  code: "job_tech_changed",
  when: "techId is not the job's tech now. Nothing was saved: read the job again",
} as const;

// Spec: agent-os/specs/2026-12-14-0300-job-status
export const moveJobStatus = defineRoute({
  id: "moveJobStatus",
  method: "post",
  path: "/v1/jobs/{jobId}/status",
  tag: "jobs",
  summary:
    "Move a job on the way or arrived, in legal order: your own, or any job if you see every job. Sending its current status again answers the job.",
  access: "job.update_status",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    status: z.enum(movableStatuses),
    location: statusPointSchema.optional().describe("The phone's GPS point, if allowed"),
    techId: seenTechId,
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
    jobTechChanged,
  ],
});

// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764)
export const doJobNow = defineRoute({
  id: "doJobNow",
  method: "post",
  path: "/v1/jobs/{jobId}/now",
  tag: "jobs",
  summary:
    "Do a taken job now: its planned time becomes now. For the job's own tech, or someone with job.create and job.view_all. The status stays accepted, and the customer is told nothing. A job whose time already came changes nothing",
  access: ["job.update_status", "job.create"],
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    techId: z.uuid().describe("The tech the person saw on the job; another one now is a 409"),
    allowOverlap: z
      .boolean()
      .default(false)
      .describe("Send true after the person saw the overlap warning"),
  }),
  response: {
    status: 200,
    schema: z.object({
      techNotified: z
        .boolean()
        .describe("true when the job's tech got a job_changed notification; never for the caller"),
    }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job they can see",
    },
    { status: 409, code: "illegal_status_change", when: "The job is not accepted (any more)" },
    {
      status: 409,
      code: "tech_busy",
      when: "The tech has another taken job at this time and allowOverlap is not true. details lists each (path busyJobIds, message = job id)",
    },
    jobTechChanged,
    passedJobRefusal,
  ],
});

/** How the customer paid (F4). Card means the business's own terminal. */
export const paymentMethods = ["cash", "card", "check", "zelle", "venmo"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

/** Who paid for a part, or who received the customer's money. */
export const moneyParties = ["tech", "business"] as const;
export type MoneyParty = (typeof moneyParties)[number];

/** Who received the money unless the tech switches it (issue #6): card goes to the business. */
export const defaultPaidTo = (method: PaymentMethod): MoneyParty =>
  method === "card" ? "business" : "tech";

const closeCents = z.int().min(0).max(MAX_CLOSE_CENTS);

export const partLineSchema = z.object({
  name: z.string().trim().min(1).max(MAX_PART_NAME),
  quantity: z.int().min(1).max(999),
  costCents: closeCents.describe("Cents for the whole line"),
  paidBy: z.enum(moneyParties),
  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1008)
  customerCents: closeCents
    .min(1)
    .nullable()
    .optional()
    .describe(
      "What the customer pays for the whole line, inside amountCents: its own line on the receipt and the invoice. Null or left out: inside the price, and no customer document names the part",
    ),
});
/** What the customer pays, line by line, as the receipt says it: never a part's cost or who paid it. */
export const customerLinesSchema = z.object({
  jobCents: z.int().describe("The job's own line: amountCents less the fee and the parts here"),
  serviceFeeCents: z.int().describe("0: no fee"),
  parts: z.array(z.object({ name: z.string(), quantity: z.int(), customerCents: z.int() })),
});
export type CustomerLines = z.infer<typeof customerLinesSchema>;
const customerLines = customerLinesSchema
  .nullable()
  .optional()
  .describe(
    "Null: no fee and no customer price, or a later amount too low to hold them; the receipt says one line. Left out by an API from before it",
  );
export type PartLine = z.infer<typeof partLineSchema>;
/** A part a close takes in. Answers keep `partLineSchema` (see text-inputs.ts). */
export const partLineInput = partLineSchema.extend({
  name: cleanLine(z.string().trim().min(1).max(MAX_PART_NAME)),
});

export const closeResults = ["done", "customer_canceled"] as const;
export type CloseResult = (typeof closeResults)[number];

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
/** What the customer of a job closed as not paid owes. The amounts are null while it has no price. */
export const notPaidSchema = z.object({
  amountCents: z.int().nullable().describe("The price before tax; null: no price yet"),
  taxBasisPoints: savedTaxRate,
  taxCents: z.int().nullable(),
  totalCents: z.int().nullable().describe("What the customer owes, tax too"),
});
export type NotPaid = z.infer<typeof notPaidSchema>;
const notPaid = notPaidSchema
  .nullable()
  .optional()
  .describe(
    "A job closed as not paid, until markJobPaid; null on any other job. Left out by an API from before it",
  );

export const closeSchema = z.object({
  result: z.enum(closeResults),
  closedAt: z.iso.datetime(),
  closedBy: z.uuid(),
  cancelReason: z.string().nullable(),
  money: z
    .object({
      amountCents: z.int().describe("Before tax"),
      ...taxOnAmount,
      parts: z.array(partLineSchema),
      partsCents: z.int(),
      customerLines,
      paymentMethod: z.enum(paymentMethods),
      paidTo: z.enum(moneyParties),
      techPercent: z.int(),
      techShareCents: z.int(),
      businessShareCents: z.int(),
      balanceChangeCents: z
        .int()
        .describe("The tech's ledger move: positive, the business owes the tech"),
    })
    .nullable()
    .describe("null when the customer canceled, or did not pay yet"),
  notPaid,
});
export type JobClose = z.infer<typeof closeSchema>;

// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866)
export const MAX_NEXT_TIME_NOTE = 300;
/** What the last visit left for this one: same customer, same address. Never sent to the customer. */
export const nextTimeNoteSchema = z.object({
  id: z.uuid(),
  text: z.string(),
  at: z.iso.datetime().describe("When the job it was written on was closed"),
  byName: z.string().nullable().describe("null: their details were erased"),
  isMine: z.boolean().describe("The caller wrote it"),
});
export type NextTimeNote = z.infer<typeof nextTimeNoteSchema>;
const nextTimeNote = nextTimeNoteSchema
  .nullable()
  .optional()
  .describe(
    "The newest note left on an earlier job of this customer at this address; null: none. On a job the caller added as a tech only their own. Missing in a copy saved by an older app",
  );

export const removeNextTimeNote = defineRoute({
  id: "removeNextTimeNote",
  method: "delete",
  path: "/v1/next-time-notes/{noteId}",
  tag: "jobs",
  summary:
    "Remove a note for next time and wipe its text: who wrote it, or who sees every job and the customers. Already removed: also 204",
  access: "job.close",
  params: z.object({ noteId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 204 },
  errors: [
    { status: 404, code: "not_found", when: "No such note, or it is not the caller's to remove" },
  ],
});

// Spec: agent-os/specs/2027-01-02-1030-source-after-close (B1050). Apart from the close, which never waits for it.
export const setJobSource = defineRoute({
  id: "setJobSource",
  method: "put",
  path: "/v1/jobs/{jobId}/source",
  tag: "jobs",
  summary:
    "Set where the customer of a job came from, in any state of the job, also closed; null clears it. The job's own tech, or who sees every job. Nothing else changes and nobody is told. Sending it again answers the same",
  access: "job.close",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({ businessId: z.uuid(), leadSource: z.enum(leadSources).nullable() }),
  response: { status: 204 },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "No such job in this business, not the caller's, or a job from a file",
    },
    passedJobRefusal,
  ],
});

// Spec: agent-os/specs/2026-12-27-1520-nice-work (B867)
export const MAX_THANKS = 300;
const thanksText = z.string().nullable().describe('null: one press, "Nice work"');
const jobsDone = z
  .int()
  .nullable()
  .describe("100, 200 and so on when it was that done job of the tech in the business; else null");
export const jobThanksSchema = z.object({
  jobsDone,
  sent: z
    .object({
      text: thanksText,
      at: z.iso.datetime(),
      seenAt: z.iso.datetime().nullable().describe("When the tech said they got it"),
      byName: z.string().nullable().describe("null: their details were erased"),
      isMine: z.boolean().describe("The caller sent it"),
    })
    .nullable()
    .describe("null: nothing sent yet, and the caller can send one"),
});
export type JobThanks = z.infer<typeof jobThanksSchema>;
/** One the tech has not said "Got it" to. It never names the customer, hidden from them since the close. */
export const myThanksSchema = z.object({
  id: z.uuid(),
  text: thanksText,
  at: z.iso.datetime(),
  jobsDone,
  byName: z.string().nullable(),
  jobNumber: jobNumberSchema,
  jobTypeName: z.string().nullable(),
});
export type MyThanks = z.infer<typeof myThanksSchema>;

export const giveThanks = defineRoute({
  id: "giveThanks",
  method: "post",
  path: "/v1/jobs/{jobId}/thanks",
  tag: "jobs",
  summary:
    'Thank the tech of a done job, in one press ("Nice work") or in own words. One per job, not changed after; the same one sent again is the same thanks',
  access: "job.view_all",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    text: linesInput(MAX_THANKS).min(1).optional().describe('Leave out for a plain "Nice work"'),
  }),
  response: { status: 204 },
  errors: [
    { status: 404, code: "not_found", when: "No such job in this business" },
    {
      status: 409,
      code: "not_thankable",
      when: "The job is not done, is the caller's own, came from another business or an import, or its tech left",
    },
    {
      status: 409,
      code: "already_thanked",
      when: "Another one was sent for this job. Read the job again",
    },
  ],
});

export const listMyThanks = defineRoute({
  id: "listMyThanks",
  method: "get",
  path: "/v1/my-thanks",
  tag: "jobs",
  summary: 'What was said about your done jobs and you have not said "Got it" to, newest first',
  access: "signed_in",
  noBusinessCheck:
    "Reads across the caller's businesses; the database keeps only businesses where they still work, checked live, and only thanks sent to them",
  response: { status: 200, schema: z.object({ thanks: z.array(myThanksSchema) }) },
  errors: [],
});

export const markThanksSeen = defineRoute({
  id: "markThanksSeen",
  method: "post",
  path: "/v1/my-thanks/{thanksId}/seen",
  tag: "jobs",
  summary: '"Got it": takes the thanks off your Today and tells who sent it. Again: also 204',
  access: "signed_in",
  noBusinessCheck: "The database takes only a thanks sent to the caller, where they still work",
  params: z.object({ thanksId: z.uuid() }),
  response: { status: 204 },
  errors: [{ status: 404, code: "not_found", when: "No such thanks, or it is somebody else's" }],
});

/** What a done close takes, paid or not. */
const doneExtras = {
  taxBasisPoints: taxBasisPoints
    .nullable()
    .optional()
    .describe(
      "Tax on top of the amount: 825 is 8.25%. Send the job's rate to use it: left out, null or 0 is no tax",
    ),
  parts: z.array(partLineInput).max(50).default([]),
  serviceFeeCents: closeCents
    .min(1)
    .optional()
    .describe(
      "A service fee, inside amountCents: its own line for the customer, split like the rest",
    ),
  confirmPartsAboveAmount: z
    .boolean()
    .default(false)
    .describe("The person confirmed parts that cost more than the amount (B32)"),
  customerEmail: customerEmailSchema
    .optional()
    .describe(
      "Fills the job's customer only where it has no email; only someone who creates jobs replaces a saved one. Leave out to keep it",
    ),
  nextTimeNote: linesInput(MAX_NEXT_TIME_NOTE)
    .min(1)
    .optional()
    .describe(
      "What the next visit to this customer at this address needs to know. The customer never sees it",
    ),
  techId: seenTechId,
};

// Spec: agent-os/specs/2026-12-14-0400-close-job, before arrived: 2026-12-23-0951-owner-close-early
export const closeJob = defineRoute({
  id: "closeJob",
  method: "post",
  path: "/v1/jobs/{jobId}/close",
  tag: "jobs",
  summary:
    "Close an arrived job with the money and parts, or as not paid with a price or without one (with job.view_all also an accepted or on the way job: no skipped time is made up and the customer gets no review request), or close a taken job as customer canceled. Splits the money and writes the tech's ledger move. For a tech the answer hides the customer: address is empty, notes null, customFields {}",
  access: "job.close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.discriminatedUnion("result", [
    z.object({
      businessId: z.uuid(),
      result: z.literal("done"),
      amountCents: closeCents.describe("The price before tax, in cents"),
      paymentMethod: z.enum(paymentMethods),
      paidTo: z
        .enum(moneyParties)
        .optional()
        .describe("Who received the money; default: the business for card, else the tech"),
      ...doneExtras,
    }),
    z.object({
      businessId: z.uuid(),
      result: z
        .literal("not_paid")
        .describe(
          "Done, and the customer pays later: no split and no ledger move until markJobPaid",
        ),
      amountCents: closeCents
        .optional()
        .describe(
          "The price before tax, in cents. Leave out when there is no price yet, then with no fee and no customerCents",
        ),
      ...doneExtras,
    }),
    z.object({
      businessId: z.uuid(),
      result: z.literal("customer_canceled"),
      cancelReason: linesInput(300).min(1),
      techId: seenTechId,
    }),
  ]),
  response: { status: 200, schema: z.object({ job: jobSchema, close: closeSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job they can close",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "Done needs an arrived job, or with job.view_all an accepted, on the way or arrived one; customer canceled needs an accepted, on the way or arrived job",
    },
    jobTechChanged,
    {
      status: 409,
      code: "invoice_paid",
      when: "A not paid close of a job whose invoice is marked paid: close it as done instead",
    },
    {
      status: 409,
      code: "lines_above_amount",
      when: "serviceFeeCents and the parts' customerCents together are more than amountCents, or amountCents is left out",
    },
    {
      status: 409,
      code: "parts_above_amount_not_confirmed",
      when: "The parts cost more than the amount and confirmPartsAboveAmount is not true",
    },
  ],
});

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
export const markJobPaid = defineRoute({
  id: "markJobPaid",
  method: "post",
  path: "/v1/jobs/{jobId}/mark-paid",
  tag: "jobs",
  summary:
    "The customer paid a job closed as not paid: saves its money, split with the percent, tax rate and parts of the close, and writes the tech's ledger move now. Marks its sent invoice paid too. For the job's tech, or someone with job.view_all. For a tech the answer hides the customer, as closeJob does",
  access: "job.close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    amountCents: closeCents.describe(
      "The price before tax, in cents: the one it closed with, or the one the customer paid",
    ),
    paymentMethod: z.enum(paymentMethods),
    paidTo: z
      .enum(moneyParties)
      .optional()
      .describe("Who received the money; default: the business for card, else the tech"),
    confirmPartsAboveAmount: z
      .boolean()
      .default(false)
      .describe("The person confirmed parts that cost more than the amount (B32)"),
  }),
  response: { status: 200, schema: z.object({ job: jobSchema, close: closeSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job they can close",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job was not closed as not paid, or is paid already",
    },
    {
      status: 409,
      code: "parts_above_amount_not_confirmed",
      when: "The parts cost more than the amount and confirmPartsAboveAmount is not true",
    },
  ],
});

// Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259)
/** Most characters in a correction reason, as in a cancel or hand-back reason. */
export const MAX_CORRECTION_REASON = 300;
/** Why the owner changed the amount. Kept on the correction line; the tech reads it there. */
export const correctionReasonSchema = linesInput(MAX_CORRECTION_REASON)
  .min(1)
  .describe(
    "Why the amount changed, in the owner's words. The tech sees it on the correction line",
  );

// Spec: agent-os/specs/2026-12-19-0130-job-tech-share-change (B260)
/** A done job's new tech share: whole percent 0-100 (F4), split again like an amount fix. */
export const correctionTechPercentSchema = z
  .int()
  .min(0)
  .max(100)
  .describe(
    "The tech's new whole percent for this done job; leave out to keep the percent it closed with",
  );

// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
// Confirm below the parts (B78): agent-os/specs/2026-12-18-2310-correction-parts-confirm
export const correctJobAmount = defineRoute({
  id: "correctJobAmount",
  method: "post",
  path: "/v1/jobs/{jobId}/correct-amount",
  tag: "jobs",
  summary:
    "Change a done job's amount (owner). Splits it again with the job's percent, parts and payer, and writes a correction entry for the difference; the old entry stays",
  access: "job.change_amount_after_close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    amountCents: closeCents.describe("The new price before tax, in cents"),
    taxBasisPoints: taxBasisPoints
      .nullable()
      .optional()
      .describe("The new tax rate; leave out for the rate it closed with, null or 0 is no tax"),
    confirmPartsAboveAmount: z
      .boolean()
      .default(false)
      .describe("The person confirmed parts that cost more than the new amount (B78)"),
    reason: correctionReasonSchema,
    techPercent: correctionTechPercentSchema.optional(),
  }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      close: closeSchema,
      correctionCents: z
        .int()
        .describe("The new correction entry, from the tech's side; 0 when nothing changed"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "The reason is missing, blank or longer than 300 characters (B259), or has a control character other than a tab or line break, or half a surrogate pair (B571), or techPercent is not a whole percent 0 to 100 (B260)",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "Only a done job has an amount to correct",
    },
    {
      status: 409,
      code: "parts_above_amount_not_confirmed",
      when: "The parts cost more than the new amount and confirmPartsAboveAmount is not true",
    },
    passedJobRefusal,
  ],
});

// Spec: agent-os/specs/2026-12-18-2300-web-owner-correction (B240). Reads only, writes nothing.
const correctionSplitSchema = z.object({
  amountCents: z.int().describe("Before tax"),
  ...taxOnAmount,
  techShareCents: z.int().describe("What the tech keeps: their parts back plus their cut"),
  businessShareCents: z.int().describe("The business's share: its parts back plus its cut"),
  businessKeepsCents: z
    .int()
    .describe("The business's cut: its share less the parts it paid, below zero on a loss"),
});

export const correctionPreviewSchema = z.object({
  techPercent: z.int(),
  partsCents: z.int().describe("Every part line"),
  paidTo: z.enum(moneyParties),
  now: correctionSplitSchema.describe("The job's amount and shares as saved"),
  after: correctionSplitSchema
    .nullable()
    .describe("The split correctJobAmount would save; null when nothing to change was sent"),
});
export type CorrectionPreview = z.infer<typeof correctionPreviewSchema>;

export const previewJobCorrection = defineRoute({
  id: "previewJobCorrection",
  method: "get",
  path: "/v1/jobs/{jobId}/correction-preview",
  tag: "jobs",
  summary:
    "A done job's saved money, and the split a correction to amountCents would save, with the job's percent, parts and payer. Writes nothing",
  access: "job.change_amount_after_close",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({
    businessId: z.uuid(),
    amountCents: z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_CLOSE_CENTS)
      .optional()
      .describe("The new price before tax, in cents"),
    taxBasisPoints: z
      .preprocess(
        (value) => (value === "" ? undefined : value),
        z.coerce.number().int().min(0).max(estimateLimits.maxTaxBasisPoints).optional(),
      )
      .describe("The new tax rate; 0 is no tax, left out: the rate it closed with"),
    // An empty "?techPercent=" means not sent; z.coerce alone would read it as 0%.
    techPercent: z
      .preprocess(
        (value) => (value === "" ? undefined : value),
        z.coerce.number().int().min(0).max(100).optional(),
      )
      .describe("The tech's new whole percent; after is split with it (B260)"),
  }),
  response: { status: 200, schema: z.object({ preview: correctionPreviewSchema }) },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "amountCents is not whole cents 0 to the most, techPercent is not a whole percent 0 to 100, or taxBasisPoints is not whole basis points 0 to 10000",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "Only a done job has an amount to correct",
    },
  ],
});

// Spec: agent-os/specs/2026-12-14-1420-owner-cancel-job, taken jobs: 2026-12-15-1700-cancel-taken-job
export const cancelJob = defineRoute({
  id: "cancelJob",
  method: "post",
  path: "/v1/jobs/{jobId}/cancel",
  tag: "jobs",
  summary:
    "Cancel a job that is not closed (new, offered, accepted, on the way or arrived) with a reason; its open offers and its tech's accepted offer close, a taken job's tech gets a job_changed notification, and on a job not taken yet each tech with an open offer gets offer_canceled. No money moves. Sending it again, or canceling a job already canceled, answers the canceled job. Needs job.view_all too (the answer is the whole job)",
  access: "job.cancel",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    reason: linesInput(300).min(1),
  }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      techNotified: z
        .boolean()
        .describe("True when this cancel saved a job_changed notification for the job's tech"),
    }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is done (a done job is not canceled; its amount is fixed with correctJobAmount)",
    },
  ],
});

// Spec: agent-os/specs/2026-12-15-1030-edit-job, agent-os/specs/2026-12-19-0245-edit-time-reminder
/** The job fields an edit may change. Phone, customer and tech are not edited here. */
const jobEditFields = z.object({
  address: addressInput.optional(),
  jobTypeId: z.uuid().optional().describe("Send customFields with it"),
  customFields: customFieldsInput
    .optional()
    .describe("Replaces all custom fields; checked against jobTypeId. Send jobTypeId with it"),
  scheduledAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe(
      `UTC; null = now. A changed time more than ${SCHEDULED_AT_GRACE_MINUTES} minutes in the past is refused`,
    ),
  urgent: z.boolean().optional(),
  durationMinutes: jobLengthMinutesSchema
    .optional()
    .describe("Minutes. A new jobTypeId without it takes that job type's length"),
  quotedPriceCents: quotedPriceCents
    .nullable()
    .optional()
    .describe("Cents, before tax; null clears it"),
  taxBasisPoints: taxBasisPoints
    .nullable()
    .optional()
    .describe("Tax on top of the price: 825 is 8.25%; null clears it"),
  leadSource: z.enum(leadSources).nullable().optional().describe("null clears it"),
  notes: notesInput.nullable().optional().describe("null or blank clears it"),
});

export const editJob = defineRoute({
  id: "editJob",
  method: "patch",
  path: "/v1/jobs/{jobId}",
  tag: "jobs",
  summary:
    "Change a job's details before it closes; only the fields sent change. Free before accept; after accept the tech who holds the job gets a job_changed notification. An edit that changes nothing saves and notifies nothing. Needs job.view_all too (the answer is the whole job)",
  access: "job.create",
  params: z.object({ jobId: z.uuid() }),
  body: z
    .object({
      businessId: z.uuid(),
      ...jobEditFields.shape,
      placeId: placeIdSchema
        .optional()
        .describe(
          "Send with a new address picked from suggestAddresses. A new address without it, or one the API can't look up, clears the place",
        ),
      // B204: not a field to change, so a body with only it is still refused.
      allowOverlap: z
        .boolean()
        .default(false)
        .describe("Send true after the owner saw the overlap warning"),
    })
    .refine((body) => Object.keys(jobEditFields.shape).some((key) => key in body), {
      message: "Send at least one field to change",
    })
    .refine((body) => (body.jobTypeId === undefined) === (body.customFields === undefined), {
      message: "Send jobTypeId and customFields together",
      path: ["customFields"],
    })
    .refine((body) => body.placeId === undefined || body.address !== undefined, {
      message: "Send placeId only with a new address",
      path: ["placeId"],
    }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      techNotified: z
        .boolean()
        .describe("True when this edit saved a job_changed notification for the job's tech"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "No field to change, a field is wrong, a text has a control character (notes may have tabs and line breaks) or half a surrogate pair, jobTypeId and customFields not sent together, a custom field breaks its job type (path customFields.<key>), the job type is not in the business (path jobTypeId), or a changed scheduledAt is more than 5 minutes (SCHEDULED_AT_GRACE_MINUTES) in the past (path scheduledAt)",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is closed (done or canceled). A closed job's amount is fixed with correctJobAmount",
    },
    {
      status: 409,
      code: "tech_busy",
      when: "The job is taken, its time, length or job type changes, its tech has another taken job whose time overlaps the new one, and allowOverlap is not true. details lists each (path busyJobIds, message = job id)",
    },
    passedJobRefusal,
  ],
});

// Spec: agent-os/specs/2026-12-15-2100-edit-job-types (B112)
/** Longest job type name, counted as zod does (`name.length`, after trim). */
export const JOB_TYPE_NAME_MAX = 60;
const jobTypeName = cleanLine(z.string().trim().min(1).max(JOB_TYPE_NAME_MAX));
const jobTypePrice = quotedPriceCents.nullable();

// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751)
/** Most questions (custom fields) one job type may ask. */
export const MAX_JOB_TYPE_FIELDS = 10;
/** Longest question, counted as zod does (`label.length`, after trim). */
export const FIELD_LABEL_MAX = 60;
const fieldInputSchema = z
  .object({
    key: keySchema
      .max(FIELD_LABEL_MAX)
      .optional()
      .describe("A saved question's key; leave out for a new one, the API makes it from the label"),
    label: cleanLine(z.string().trim().min(1).max(FIELD_LABEL_MAX)),
    type: z.enum(fieldTypes),
    required: z.boolean(),
    options: z
      .array(cleanLine(z.string().trim().min(1).max(200)))
      .min(1)
      .max(20)
      .optional(),
  })
  .refine((field) => (field.type === "select") === (field.options !== undefined), {
    message: "A select field has options; other fields have none",
    path: ["options"],
  });
/** One question as the API takes it. */
export type FieldInput = z.infer<typeof fieldInputSchema>;
const fieldsInput = z
  .array(fieldInputSchema)
  .max(MAX_JOB_TYPE_FIELDS)
  .superRefine((fields, context) => {
    const labels = fields.map(({ label }) => label.toLowerCase());
    const keys = fields.map(({ key }) => key);
    fields.forEach(({ key }, at) => {
      if (labels.indexOf(labels[at] ?? "") < at) {
        context.addIssue({ code: "custom", message: "Asked twice", path: [at, "label"] });
      }
      if (key !== undefined && keys.indexOf(key) < at) {
        context.addIssue({ code: "custom", message: "Key used twice", path: [at, "key"] });
      }
    });
  });

const newFieldsInput = fieldsInput.superRefine((fields, context) => {
  fields.forEach(({ key }, at) => {
    if (key !== undefined) {
      const message = "A new job type has no saved question";
      context.addIssue({ code: "custom", message, path: [at, "key"] });
    }
  });
});

const jobTypeNameTaken = {
  status: 409,
  code: "job_type_name_taken",
  when: "A live job type of the business has this name (case and outer spaces ignored)",
} as const;
const jobTypeNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or the job type is missing, archived or in another business",
} as const;

export const addJobType = defineRoute({
  id: "addJobType",
  method: "post",
  path: "/v1/job-types",
  tag: "jobs",
  summary: "Add a job type to the business, after the others. Its key is made from the name",
  access: "business.manage",
  idempotent: true,
  body: z
    .object({
      businessId: z.uuid(),
      name: jobTypeName,
      icon: z.enum(jobTypeIcons),
      durationMinutes: z.int().min(5).max(1440),
      priceMinCents: jobTypePrice,
      priceMaxCents: jobTypePrice,
      fields: newFieldsInput
        .optional()
        .describe("The questions New job asks for it, in order; leave out for none"),
    })
    .refine(
      (body) =>
        body.priceMinCents === null ||
        body.priceMaxCents === null ||
        body.priceMinCents <= body.priceMaxCents,
      { message: "Min price is above max price", path: ["priceMinCents"] },
    ),
  response: { status: 201, schema: z.object({ jobType: jobTypeSchema }) },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    jobTypeNameTaken,
    {
      status: 409,
      code: "job_types_full",
      when: `The business already has MAX_JOB_TYPES (${MAX_JOB_TYPES}) live job types`,
    },
  ],
});

const jobTypeEditFields = z.object({
  name: jobTypeName.optional(),
  priceMinCents: jobTypePrice.optional(),
  priceMaxCents: jobTypePrice.optional(),
  fields: fieldsInput
    .optional()
    .describe("All its questions, in order: one left out is not asked any more"),
});

export const editJobType = defineRoute({
  id: "editJobType",
  method: "patch",
  path: "/v1/job-types/{jobTypeId}",
  tag: "jobs",
  summary:
    "Rename a job type, or change its price range or the questions it asks; only the fields sent change. Jobs keep the old name, price and questions: when jobs use the type, the answer is a new job type (new id) and the old one is archived. An edit that changes nothing writes nothing",
  access: "business.manage",
  params: z.object({ jobTypeId: z.uuid() }),
  body: z
    .object({ businessId: z.uuid(), ...jobTypeEditFields.shape })
    .refine((body) => Object.keys(jobTypeEditFields.shape).some((key) => key in body), {
      message: "Send at least one field to change",
    })
    .refine(
      (body) =>
        body.priceMinCents == null ||
        body.priceMaxCents == null ||
        body.priceMinCents <= body.priceMaxCents,
      { message: "Min price is above max price", path: ["priceMinCents"] },
    ),
  response: { status: 200, schema: z.object({ jobType: jobTypeSchema }) },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "No field to change, a field is wrong, a question's key is not one the job type has (path fields.N.key), or the new min price is above the max price (sent or stored; path priceMinCents)",
    },
    jobTypeNotFound,
    jobTypeNameTaken,
  ],
});

export const archiveJobType = defineRoute({
  id: "archiveJobType",
  method: "post",
  path: "/v1/job-types/{jobTypeId}/archive",
  tag: "jobs",
  summary:
    "Archive a job type: new jobs can't use it and listJobTypes leaves it out. Jobs that use it keep it. Sending it again answers the same",
  access: "business.manage",
  params: z.object({ jobTypeId: z.uuid() }),
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ archivedAt: z.iso.datetime() }) },
  errors: [jobTypeNotFound],
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298, Edan #485). Owner only: split
// percents are never in listJobTypes, which every member reads.
/** One live job type's default tech percent. */
export const jobTypePercentSchema = z.object({
  jobTypeId: z.uuid(),
  name: z.string(),
  techPercent: z
    .int()
    .min(0)
    .max(100)
    .nullable()
    .describe(
      "Whole percent 0-100 for the tech on jobs of this type; beats the tech's and the business default, the job percent beats it. null: not set",
    ),
});
export type JobTypePercent = z.infer<typeof jobTypePercentSchema>;

export const listJobTypePercents = defineRoute({
  id: "listJobTypePercents",
  method: "get",
  path: "/v1/job-types/percents",
  tag: "jobs",
  summary:
    "Each live job type's default tech percent, in pack order (listJobTypes order). For those who set split percents",
  access: "team.manage",
  revalidate: "private, no-cache",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ percents: z.array(jobTypePercentSchema).max(MAX_JOB_TYPES) }),
  },
  errors: [{ status: 404, code: "not_found", when: "The caller is not in the business" }],
});

export const setJobTypePercent = defineRoute({
  id: "setJobTypePercent",
  method: "put",
  path: "/v1/job-types/{jobTypeId}/percent",
  tag: "jobs",
  summary:
    "Set a job type's default tech percent, or null to clear it. The same job type id stays (no new version). It counts for jobs closed after the change only; closed jobs and their ledger lines keep their percent. Sending it again answers the same",
  access: "team.manage",
  params: z.object({ jobTypeId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    techPercent: jobTypePercentSchema.shape.techPercent,
  }),
  response: { status: 200, schema: z.object({ percent: jobTypePercentSchema }) },
  errors: [jobTypeNotFound],
});

/** The owner's split percent for one job (B65); null: the tech's percent or the default counts. */
export const jobPercentSchema = z.object({
  businessId: z.uuid(),
  jobId: z.uuid(),
  jobPercent: z
    .int()
    .min(0)
    .max(100)
    .nullable()
    .describe(
      "Whole percent 0-100 for the tech; beats the job type's, the tech's and the business default",
    ),
});
export type JobPercent = z.infer<typeof jobPercentSchema>;

// Spec: agent-os/specs/2026-12-15-0628-job-percent
export const setJobPercent = defineRoute({
  id: "setJobPercent",
  method: "put",
  path: "/v1/jobs/{jobId}/percent",
  tag: "jobs",
  summary:
    "Set the split percent of one open job (owner), or null to follow the job type's percent, else the tech's, else the business default. The close uses it. Sending it again answers the same",
  access: "team.manage",
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    jobPercent: jobPercentSchema.shape.jobPercent,
  }),
  response: { status: 200, schema: z.object({ percent: jobPercentSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is closed (done or canceled); a closed job keeps the percent it closed with",
    },
  ],
});

// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187). Reads only, writes nothing.
export const jobPercentPreviewSchema = z.object({
  jobId: z.uuid(),
  jobPercent: jobPercentSchema.shape.jobPercent.describe("As saved"),
  followPercent: z
    .int()
    .describe(
      "What the close uses without a job percent: the job type's percent, else the tech's, else the default",
    ),
  techName: z.string().nullable().describe("null: no tech yet"),
  percent: z.int().describe("The asked percent, else the saved job percent, else followPercent"),
  quotedPriceCents: z.int().nullable(),
  partsCents: z.int().describe("Part lines saved on the job; 0 when none"),
  split: z
    .object({
      netCents: z.int().describe("Quoted price less parts"),
      techCutCents: z
        .int()
        .describe(
          "percent of netCents, and of the tax when the business splits it, rounded as the close rounds",
        ),
      businessKeepsCents: z.int().describe("netCents less techCutCents"),
    })
    .nullable()
    .describe("null without a quoted price"),
});
export type JobPercentPreview = z.infer<typeof jobPercentPreviewSchema>;

export const previewJobPercent = defineRoute({
  id: "previewJobPercent",
  method: "get",
  path: "/v1/jobs/{jobId}/percent-preview",
  tag: "jobs",
  summary:
    "One open job's tech share for the owner: the saved job percent, what it follows without one, and the split of the quoted price at a percent. Writes nothing",
  access: "team.manage",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({
    businessId: z.uuid(),
    // An empty "?jobPercent=" means not sent; z.coerce alone would read it as 0%.
    jobPercent: z
      .preprocess(
        (value) => (value === "" ? undefined : value),
        z.coerce.number().int().min(0).max(100).optional(),
      )
      .describe("The percent to split with; default: the saved one, else followPercent"),
  }),
  response: { status: 200, schema: z.object({ preview: jobPercentPreviewSchema }) },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "jobPercent is not a whole percent 0 to 100",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is closed (done or canceled); the amount correction shows its split",
    },
  ],
});

/** Job statuses a tech works in: the job is theirs and not closed. */
export const activeJobStatuses = ["accepted", "on_the_way", "arrived"] as const;

// Spec: agent-os/specs/2026-12-14-1520-tech-job-screens
export const getJobWork = defineRoute({
  id: "getJobWork",
  method: "get",
  path: "/v1/jobs/{jobId}/work",
  tag: "jobs",
  summary:
    "Your own active job (accepted, on the way or arrived) as you work it: the job, its job type and who to call",
  access: "job.update_status",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      jobType: z.object({
        name: z.string(),
        icon: z.string(),
        // Spec: agent-os/specs/2027-01-02-0805-length-only-when-set (B1024)
        durationMinutes: z
          .int()
          .optional()
          .describe(
            "The type's usual length. The job's own length is said only when it differs. Missing in a copy saved by an older app",
          ),
      }),
      customFieldList: customFieldListSchema,
      // Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B601)
      isOwnNote: z
        .boolean()
        .optional()
        .describe(
          "The caller added this job and nobody else changed its notes since. Missing in a copy saved by an older app",
        ),
      customer: workContactSchema,
      // Spec: agent-os/specs/2026-12-26-0012-customer-not-told (B686)
      customerNotTold: z
        .boolean()
        .optional()
        .describe(
          "The job is on the way and no message about it went out to the customer. Always false on a job the caller added as a tech (B435). Missing in a copy saved by an older app",
        ),
      nextTimeNote,
      // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B903)
      stepTimes: z
        .array(z.object({ to: z.enum(activeJobStatuses), at: z.iso.datetime() }))
        .optional()
        .describe(
          "When the caller passed each step, oldest first, from when the job became theirs. Missing in a copy saved by an older app",
        ),
    }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or it is not their own active job",
    },
  ],
});

export type JobWork = z.infer<typeof getJobWork.response.schema>;

// Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job (B244)
/** The tech's own job the owner canceled: who, when and why. Never the customer (8.6). */
export const canceledJobSchema = z.object({
  id: z.uuid(),
  number: jobNumberSchema,
  businessName: z.string().describe("Shown as Canceled by {businessName}"),
  jobType: z.object({ name: z.string(), icon: z.string() }),
  start: z.iso.datetime().describe("UTC: the scheduled time, or when a now job was made"),
  canceledAt: z.iso.datetime(),
  reason: z
    .string()
    .nullable()
    .describe("The owner's cancel reason word for word; null once the customer is erased"),
});

export type CanceledJob = z.infer<typeof canceledJobSchema>;

export const getCanceledJob = defineRoute({
  id: "getCanceledJob",
  method: "get",
  path: "/v1/jobs/{jobId}/canceled",
  tag: "jobs",
  summary:
    "Your own job that someone else canceled (the owner): its number, business, job type, time, when it was canceled and the reason. No customer details",
  access: "job.update_status",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ canceledJob: canceledJobSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, the job was not theirs, it is not canceled, or they canceled it themselves",
    },
  ],
});

// Spec: agent-os/specs/2026-12-18-2000-web-job-detail (B157)
/** One status change of a job, oldest first. Never the GPS point (ADR 0011). */
export const jobTimelineEntrySchema = z.object({
  fromStatus: z.enum(jobStatuses).nullable().describe("null = the job was created"),
  toStatus: z.enum(jobStatuses),
  byName: z
    .string()
    .nullable()
    .describe("Who made the change; null when no person or not a member now"),
  at: z.iso.datetime(),
});

export type JobTimelineEntry = z.infer<typeof jobTimelineEntrySchema>;

// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (B255)
/** One offer of a job still waiting for an answer, for the owner's job drawer (B255). */
export const jobOpenOfferSchema = z.object({
  techId: z.uuid(),
  techName: z.string().nullable().describe("null when the member has no name now"),
  sentAt: z.iso.datetime(),
});

export type JobOpenOffer = z.infer<typeof jobOpenOfferSchema>;

// Spec: agent-os/specs/2026-12-19-0410-give-back-reason (B198)
/** Why a tech gave the job back (B115): the latest hand-back, while the job waits for a tech again. */
export const jobGivenBackSchema = z.object({
  techName: z.string().nullable().describe("null when the tech is not a member now"),
  reason: z.string().describe("Word for word, as the tech typed it"),
  at: z.iso.datetime(),
});

export type JobGivenBack = z.infer<typeof jobGivenBackSchema>;

/** The owner's view of one job: contact (with customer.view) and timeline. */
/** Where an imported past job came from, and its money as the file has it (B855). */
export const jobImportedSchema = z.object({
  fileName: z.string(),
  sheet: z.string(),
  row: z.int().describe("The row number the person sees in Excel"),
  importedAt: z.iso.datetime(),
  day: z.iso.date().describe("The day the job was done; the file has no time"),
  customerName: z.string().nullable().describe("The name of a row with no phone number"),
  address: z.string().nullable(),
  notes: z.string().nullable(),
  amountCents: z.int(),
  partsCents: z.int().nullable().describe("null: the file doesn't say"),
  techPayCents: z.int().nullable().describe("null: the file doesn't say"),
  keptCents: z.int().nullable().describe("null: the file doesn't say, never 0 or a guess"),
});
export type JobImported = z.infer<typeof jobImportedSchema>;

export const jobDetailSchema = z.object({
  id: z.uuid(),
  number: jobNumberSchema,
  businessId: z.uuid(),
  status: z.enum(jobStatuses),
  urgent: z.boolean(),
  scheduledAt: z.iso.datetime().nullable().describe("UTC; null = now"),
  createdAt: z.iso.datetime(),
  leadSource: z.enum(leadSources).nullable(),
  // Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273)
  jobTypeId: z.uuid().describe("The job's own type row (an edited type is a new row, B112)"),
  durationMinutes: z.int().describe("The job's length"),
  /** The job's own type row: an edited type is a new row (B112), so the range is the job's (B310). */
  jobType: z.object({
    name: z.string(),
    icon: z.string(),
    priceMinCents: z.int().nullable(),
    priceMaxCents: z.int().nullable(),
    durationMinutes: z.int().describe('The type\'s length, for "usually 1 h 30 min"'),
  }),
  techId: z.uuid().nullable(),
  techName: z.string().nullable(),
  // Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187)
  quotedPriceCents: z.int().nullable().describe("Cents, before tax"),
  taxBasisPoints: savedTaxRate,
  jobPercent: jobPercentSchema.shape.jobPercent.describe(
    "The owner's percent for this job; null: the job type's, the tech's or the business default counts",
  ),
  customer: z
    .object({
      id: z.uuid(),
      name: z.string().nullable(),
      phone: z.string().describe("E.164"),
      address: z.string(),
      notes: z.string().nullable(),
    })
    .nullable()
    .describe("null without customer.view, or once the customer is erased"),
  // Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
  notPaid,
  imported: jobImportedSchema
    .nullable()
    .optional()
    .describe("A job of an import: it can't be changed, corrected or invoiced. Else null"),
  nextTimeNote,
  thanks: jobThanksSchema
    .nullable()
    .optional()
    .describe("A done job's thanks to its tech; null: none was sent and the caller can't send one"),
  customFieldList: customFieldListSchema.describe(
    "Only the filled fields, in the job type's order; labels of the job's own type row. [] when customer is null",
  ),
  timeline: z.array(jobTimelineEntrySchema),
  openOffers: z
    .array(jobOpenOfferSchema)
    .describe(
      "Offers still waiting for an answer, of techs who can still accept and of people with a working link, oldest first; [] unless offered",
    ),
  // Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs (B297, #525 default)
  declinedTechIds: z
    .array(z.uuid())
    .describe(
      "Techs who declined this job's offer; a resend leaves them declined. [] unless new or offered",
    ),
  // Spec: agent-os/specs/2026-12-19-0410-give-back-reason (B198)
  givenBack: jobGivenBackSchema
    .nullable()
    .describe("The latest hand-back while the job waits for a tech again; else null"),
  // Spec: agent-os/specs/2026-12-26-0012-customer-not-told (B686)
  customerNotTold: z
    .boolean()
    .optional()
    .describe(
      "The job is on the way and no message about it went out to the customer; false when customer is null",
    ),
  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look
  cancelReason: z
    .string()
    .nullable()
    .optional()
    .describe(
      "A canceled job's reason, word for word; null on any other job, and when customer is null",
    ),
  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902)
  lateSince: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe("Since when the job is late, by the rule of Today; else null"),
  techPhone: z
    .string()
    .nullable()
    .optional()
    .describe("E.164, of the tech who has the job; null when closed or without team.manage"),
  // Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt (B717)
  receipt: receiptSchema
    .nullable()
    .optional()
    .describe("A done job's receipt; null on a job that is not done, and when customer is null"),
  // Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits (B692)
  receiptWaitsUntil: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe(
      "When today's email limit holds the receipt email back: it goes out by itself after this time. Null when it doesn't wait, once that time has passed, and when customer is null",
    ),
  receiptFailedAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe(
      "When the receipt email failed for good; null when it didn't, once an invoice was emailed instead, and when customer is null",
    ),
  reviewRequestWaitsUntil: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe(
      "When today's email limit holds the review request back: it goes out by itself after this time. Null when it doesn't wait or would be too late to send, once that time has passed, and when customer is null",
    ),
});

export type JobDetail = z.infer<typeof jobDetailSchema>;

export const getJobDetail = defineRoute({
  id: "getJobDetail",
  method: "get",
  path: "/v1/jobs/{jobId}",
  tag: "jobs",
  summary:
    "One job as the owner sees it: job type, tech, customer contact (with customer.view) and every status change, oldest first",
  access: "job.view_all",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ job: jobDetailSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
  ],
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B901). Reads only, writes nothing.
export const jobHistoryEventSchema = z.object({
  at: z.iso.datetime(),
  to: z.enum(jobStatuses).describe("The step the job came to; `new` is when it was added"),
  byName: z
    .string()
    .nullable()
    .describe("Who did it; null when no person did, or they are not in the business now"),
});
export type JobHistoryEvent = z.infer<typeof jobHistoryEventSchema>;

export const getJobHistory = defineRoute({
  id: "getJobHistory",
  method: "get",
  path: "/v1/jobs/{jobId}/history",
  tag: "jobs",
  summary:
    "What happened to one job, step by step, newest first, at most 200. Never where someone was",
  access: "job.view_all",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ events: z.array(jobHistoryEventSchema) }) },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
  ],
});

// Spec: agent-os/specs/2026-12-21-1030-past-job-full (B316). Reads only, writes nothing.
/** A done job's saved money for Past job's Money card, as last closed or corrected. */
export const jobMoneySchema = z.object({
  amountCents: z.int().describe("The price before tax"),
  ...taxOnAmount,
  paymentMethod: z.enum(paymentMethods),
  paidTo: z.enum(moneyParties),
  techPercent: z.int(),
  businessPercent: z.int().describe("100 less techPercent, so the phone does no percent math"),
  techName: z.string().nullable().describe("null when the tech is not a member now"),
  businessName: z.string(),
  customerLines,
  parts: z
    .array(partLineSchema)
    .optional()
    .describe("Each part with its cost, who paid it and what the customer paid for it"),
  partsAboveCostCents: z
    .int()
    .optional()
    .describe(
      "What the parts with a customer price sold for above their cost; below zero: for less",
    ),
  partsByTechCents: z.int().describe("Part lines the tech paid; 0 when none"),
  partsByBusinessCents: z.int().describe("Part lines the business paid; 0 when none"),
  techCutCents: z
    .int()
    .describe("The tech's cut: their share less the parts they paid, below zero on a loss"),
  businessCutCents: z
    .int()
    .describe("The business's cut: its share less the parts it paid, below zero on a loss"),
  receiptSentAt: z.iso
    .datetime()
    .nullable()
    .describe(
      "When the receipt email went out; null when none was sent: only the owner sends it (sendReceipt)",
    ),
});
export type JobMoney = z.infer<typeof jobMoneySchema>;

export const getJobMoney = defineRoute({
  id: "getJobMoney",
  method: "get",
  path: "/v1/jobs/{jobId}/money",
  tag: "jobs",
  summary:
    "A done job's saved money for the owner: amount, payment method, parts by payer and each side's cut, as last closed or corrected. Writes nothing",
  access: "job.view_all",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ money: jobMoneySchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or no such job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is not done (open or canceled), so it has no money",
    },
  ],
});

// Spec: agent-os/specs/2026-12-14-1720-owner-board
/** One job on the owner's board: no phone; the customer name and the address only with `customer.view`. */
export const boardJobSchema = z.object({
  id: z.uuid(),
  number: jobNumberSchema,
  /** Null without `customer.view`, with no saved name, or once the customer is erased (B121). */
  customerName: z.string().nullable(),
  status: z.enum(jobStatuses),
  urgent: z.boolean(),
  scheduledAt: z.iso.datetime().nullable(),
  jobType: z.object({ name: z.string(), icon: z.string() }),
  /** So the board can mark the tech unavailable (B149). */
  techId: z.uuid().nullable(),
  /** The tech who took it; null while no one has. */
  techName: z.string().nullable(),
  /** Made (not taken yet), last moved (taken) or closed (closed). */
  since: z.iso.datetime(),
  /** Techs who hold an open offer for it. */
  offeredTo: z.int().min(0),
  amountCents: z.int().nullable().describe("Done jobs only, before tax"),
  taxCents: listedTax.describe("Done jobs only: the tax on top of amountCents; 0 without a rate"),
  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B923). Left out by an API from before it.
  address: z.string().nullable().optional().describe("Null where customerName may not be seen"),
  quotedPriceCents: z.int().nullable().optional().describe("Cents, before tax; null when not set"),
  minutes: z.int().min(1).optional().describe("How long the job takes"),
  paymentMethod: z.enum(paymentMethods).nullable().optional().describe("Done jobs only"),
  isUnpaid: z
    .boolean()
    .optional()
    .describe(
      "Only in `closed`: closed as not paid, or its invoice was sent and is not paid. False without job.close",
    ),
  notPaid,
});

export type BoardJob = z.infer<typeof boardJobSchema>;

// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api (B371)
/** Why a job needs the owner, in the order lists show them. The first that fits wins. */
export const needsYouReasons = ["late", "no_tech", "not_closed"] as const;

export type NeedsYouReason = (typeof needsYouReasons)[number];

// Spec: agent-os/specs/2026-12-22-1807-today-api (B375)
/** Why something is under Needs you on Today, in the order it is listed. */
export const todayReasons = [...needsYouReasons, "question", "balance"] as const;

export type TodayReason = (typeof todayReasons)[number];

/** Most rows under Needs you; `needsYouCount` says them all. */
export const MAX_NEEDS_YOU = 50;

/** Most jobs under Coming up; `comingUp.count` says them all. */
export const MAX_COMING_UP = 10;

/** One row under Needs you, with what its one button needs. */
export const todayItemSchema = z.discriminatedUnion("reason", [
  z
    .object({
      reason: z.literal("late"),
      job: boardJobSchema,
      lateSince: z.iso.datetime().describe("UTC. Count the minutes late from here"),
      techPhone: z
        .string()
        .nullable()
        .describe("Null without team.manage, when none is saved, or when the tech is the caller"),
    })
    .describe("Call the tech; no button without a phone"),
  z.object({ reason: z.literal("no_tech"), job: boardJobSchema }).describe("Assign"),
  z
    .object({
      reason: z.literal("not_closed"),
      job: boardJobSchema.describe("The oldest of them"),
      jobs: z.int().min(1),
      sinceDay: z.iso.date().describe("The day the oldest started, in the business time zone"),
      techName: z.string().nullable().describe("Null when they are more than one tech's"),
    })
    .describe("Every job left open from an earlier day, in one row. Review"),
  z
    .object({
      reason: z.literal("question"),
      job: boardJobSchema,
      techName: z.string().nullable(),
      askedAt: z.iso.datetime(),
    })
    .describe(
      "A tech asked about their line of this job. Review. Only with balance.view_all and balance.view_own",
    ),
  z
    .object({
      reason: z.literal("balance"),
      techId: z.uuid(),
      techName: z.string().nullable(),
      balanceCents: z
        .int()
        .describe("Below zero: the tech owes. Above: the business owes the tech"),
      jobs: z.int().min(0).describe("Jobs not settled yet"),
      settledAt: z.iso.datetime().nullable().describe("The last settle-up; null when none yet"),
    })
    .describe(
      "Only on the settle-up day. Settle up. Only with balance.view_all and balance.view_own",
    ),
]);

export type TodayItem = z.infer<typeof todayItemSchema>;

/** Only on a tech who is off that day: they are not free and get no offer, but can be assigned (B624). */
export const offUntilSchema = z.iso
  .date()
  .optional()
  .describe("Only when they are off that day: their last day off, a calendar day of the business");

/** One tech on Today: on a job now, or free. */
export const todayTechSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  phone: z
    .string()
    .nullable()
    .describe("Null without team.manage, when none is saved, or when the tech is the caller"),
  available: z
    .boolean()
    .describe("False when the tech takes no offers now (B75), or is off today (B624)"),
  now: z
    .object({ job: boardJobSchema, start: z.iso.datetime() })
    .nullable()
    .describe("On the way, arrived, or accepted with its start passed; null when free"),
  freeUntil: z.iso
    .datetime()
    .nullable()
    .describe("Start of the next accepted job today; null when none, or when on a job"),
  offUntil: offUntilSchema,
});

export type TodayTech = z.infer<typeof todayTechSchema>;

const boardSchema = z.object({
  /** IANA zone of the business; days follow it, never the phone's or the server's. */
  timeZone: z.string(),
  /** The business's today, `yyyy-mm-dd`. */
  day: z.iso.date(),
  /** Live jobs whose time has come: not taken yet, or taken and not closed. */
  openNow: z.array(boardJobSchema),
  /** Not closed and scheduled later today. */
  today: z.array(boardJobSchema),
  /** Done or canceled today. */
  closed: z.array(boardJobSchema),
  revenueCents: z.int().describe("What customers paid for the jobs done today, tax too"),
  needsYou: z
    .array(todayItemSchema)
    .max(MAX_NEEDS_YOU)
    .describe(
      "Late, no tech, not closed, question, balance; the oldest first, balances by tech name",
    ),
  needsYouCount: z.int().min(0).describe("Every row under Needs you, past the listed ones too"),
  /** Jobs that wait to be paid. Beside `needsYou`: an app fails on a reason it doesn't know. */
  unpaid: z
    .object({
      invoices: z.int().min(1),
      totalCents: z.int().min(0).describe("What the customers owe, tax too"),
    })
    .nullable()
    .describe(
      "Done jobs not paid for more than 7 days, since the invoice was sent or the job closed as not paid. Each job once. Null when none, or without job.close. Not in needsYou or needsYouCount",
    ),
  // Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs
  comingUp: z
    .object({
      jobs: z.array(boardJobSchema).max(MAX_COMING_UP).describe("The earliest first"),
      count: z.int().min(0).describe("Every such job, past the listed ones too"),
    })
    .describe("Taken jobs, not set off to, planned for after today"),
  techs: z.array(todayTechSchema).describe("Everyone who can take jobs now, by name"),
  totals: z
    .object({
      jobs: z.int().min(0),
      done: z.int().min(0),
      inProgress: z.int().min(0).describe("On the way or arrived"),
      bookedCents: z
        .int()
        .describe(
          "Amounts of done jobs with their tax, plus quoted prices of open ones before tax",
        ),
      paidCents: z
        .int()
        .nullable()
        .optional()
        .describe(
          "revenueCents without the jobs whose invoice still waits. Null without job.close. Left out by an API from before B923",
        ),
      paidBeforeTaxCents: z
        .int()
        .nullable()
        .optional()
        .describe("paidCents without the tax. Null without job.close. Left out by an older API"),
      booked: z
        .object({
          withTaxCents: z.int().describe("Quoted prices with each job's own tax"),
          beforeTaxCents: z.int().describe("Quoted prices before tax"),
          noPrice: z.int().min(0).describe("Jobs among them with no price yet"),
        })
        .optional()
        .describe("Only the jobs not finished yet (B1004). Left out by an older API"),
      techsOweCents: z
        .int()
        .nullable()
        .describe("Null without both balance.view_all and balance.view_own"),
      leftCents: z
        .int()
        .nullable()
        .describe(
          "What is left for the business of today's jobs, after the techs' part and the parts, before tax: done ones as closed, open ones by their price and the percent the close would use now; a job with no price counts 0. Below zero when parts cost more. Null as techsOweCents, and from an older API",
        ),
      leftWithTaxCents: z
        .int()
        .nullable()
        .optional()
        .describe(
          "leftCents with the tax on top of the same jobs, less the part a tech gets of it (B1004). Null as leftCents, left out by an older API",
        ),
    })
    .describe("Of jobs that start today, canceled ones left out; techs owe is of all time"),
  settleUpOn: z.iso.date().describe("The next settle-up date; today on that weekday (B195)"),
});

export const getBoard = defineRoute({
  id: "getBoard",
  method: "get",
  path: "/v1/board",
  tag: "jobs",
  summary:
    "The owner's board for one business: what needs the owner and why, each tech now, jobs open now, later today, coming up and closed today, by the business time zone, and the day's totals",
  access: "job.view_all",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: boardSchema,
    // An API older than the app has no `unpaid` (B640), `comingUp` (B761) or `leftCents` (B897) yet.
    reads: boardSchema.extend({
      totals: boardSchema.shape.totals.extend({
        leftCents: boardSchema.shape.totals.shape.leftCents.default(null),
      }),
      unpaid: boardSchema.shape.unpaid.default(null),
      comingUp: boardSchema.shape.comingUp.default({ jobs: [], count: 0 }),
    }),
  },
  errors: [{ status: 404, code: "not_found", when: "The caller is not in the business" }],
});

export type Board = z.infer<typeof getBoard.response.schema>;

// Spec: agent-os/specs/2026-12-18-2200-calendar-block-price (B264)
/**
 * A Day block's price and offer count: same rules as the board row (B121) and the assign
 * drawer (B228).
 */
export const calendarJobPriceSchema = z.object({
  quotedPriceCents: z.int().nullable().describe("Cents; null when not set"),
  offeredTo: z.int().min(0).describe("Techs who hold an open offer; 0 unless offered"),
});

export type CalendarJobPrice = z.infer<typeof calendarJobPriceSchema>;

// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api (B371)
/** Since when a job is late and who to call: one rule in the Jobs table and the calendar (B502). */
export const jobLateSchema = z.object({
  lateSince: z.iso
    .datetime()
    .nullable()
    .describe("UTC. Count the minutes late from here; null when the tech is not late"),
  techPhone: z
    .string()
    .nullable()
    .describe("Only with team.manage, and only while the tech holds the open job"),
});

// Spec: agent-os/specs/2026-12-14-2030-calendar, 2026-12-23-0651-calendar-customers (B502)
/** One job block on the owner's calendar (F11). Canceled jobs show only when asked for. */
// Where a job stands in the lists and the calendar (B627).
const shownStartSchema = z.iso
  .datetime()
  .describe(
    "UTC. The scheduled time, or when the job was made for a now job. A done job: when it was closed",
  );
const plannedStartSchema = z.iso
  .datetime()
  .optional()
  .describe(
    "UTC. Only on a job that was done on another business day than planned: the time it was planned for",
  );

export const calendarJobSchema = z.object({
  id: z.uuid(),
  number: jobNumberSchema
    .optional()
    .describe("Always sent; left out only by an API from before it"),
  status: z.enum(jobStatuses),
  urgent: z.boolean(),
  /** The tech's column; null = the Unassigned column (not taken yet). */
  techId: z.uuid().nullable(),
  jobType: z.object({ name: z.string(), icon: z.string() }),
  address: z
    .string()
    .describe(
      "Empty text without customer.view, unless it is the caller's own open job, as in the Jobs table",
    ),
  start: shownStartSchema,
  plannedStart: plannedStartSchema,
  /** Length from the job type. */
  minutes: z.int().min(1),
  ...calendarJobPriceSchema.shape,
  customerName: boardJobSchema.shape.customerName.describe(
    "Null without customer.view, with no saved name, or once the customer is erased",
  ),
  ...jobLateSchema.shape,
});

export type CalendarJob = z.infer<typeof calendarJobSchema>;

export const getCalendar = defineRoute({
  id: "getCalendar",
  method: "get",
  path: "/v1/calendar",
  tag: "jobs",
  summary:
    "The owner's calendar for one business: a column per tech, the jobs that start in the asked days by the business time zone, and those not taken yet",
  access: "job.view_all",
  query: z.object({
    businessId: z.uuid(),
    from: z.iso.date().describe("First day, `yyyy-mm-dd` in the business time zone"),
    days: z.coerce.number().int().min(1).max(MAX_CALENDAR_DAYS).default(1),
    // Text, not a boolean: z.coerce.boolean() reads "false" as true.
    includeCanceled: z
      .enum(["true", "false"])
      .optional()
      .describe("`true` adds canceled jobs; left out, they stay out (B502)"),
  }),
  response: {
    status: 200,
    schema: z.object({
      /** IANA zone of the business; days follow it, never the phone's or the server's. */
      timeZone: z.string(),
      from: z.iso.date(),
      days: z.int(),
      /** Active members who can take jobs, plus anyone holding a job in these days, by name. */
      techs: z.array(z.object({ id: z.uuid(), name: z.string() })),
      /** Not deleted, starting in these days, by start; canceled only with includeCanceled. */
      jobs: z.array(calendarJobSchema),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or days is not 1 to 7" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type Calendar = z.infer<typeof getCalendar.response.schema>;

// Spec: agent-os/specs/2026-12-15-0107-free-techs
/** Another job of the tech that meets this job's time (the B23 overlap rule). Times only. */
export const techClashSchema = z.object({
  jobId: z.uuid(),
  /** UTC. */
  start: z.iso.datetime(),
  minutes: z.int().min(1),
});

/** One tech in the assign drawer: free for the job's time, or how much they overlap. */
export const freeTechSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** Holds this job now (the move drawer's "Now"). */
  current: z.boolean(),
  /** Minutes of the job's time covered by a clash, counted once. 0 = free. */
  overlapMinutes: z.int().min(0),
  freeFrom: z.iso
    .datetime()
    .nullable()
    .describe("UTC. Latest end of the tech's jobs that day, at or before the job's start"),
  freeUntil: z.iso
    .datetime()
    .nullable()
    .describe("UTC. Earliest start of the tech's jobs that day, after the job's start"),
  jobsThatDay: z
    .int()
    .min(0)
    .describe(
      "Jobs the tech holds or closed in this business on the job's day, in its time zone, this job too when they hold it. Canceled jobs don't count",
    ),
  /** Same ids assign answers in 409 tech_busy; ordered by start. */
  clashes: z.array(techClashSchema),
  offUntil: offUntilSchema,
});

export type FreeTech = z.infer<typeof freeTechSchema>;

// Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header (B228)
/**
 * The assign drawer's header: same rules as the board row (B121), so the two never disagree.
 * The getFreeTechs answer carries it as `job`.
 */
export const freeTechsJobSchema = z.object({
  number: jobNumberSchema,
  customerName: z
    .string()
    .nullable()
    .describe("Null without customer.view, with no saved name, or once the customer is erased"),
  quotedPriceCents: z.int().nullable().describe("Cents; null when not set"),
  offeredTo: z.int().min(0).describe("Techs who hold an open offer; 0 unless offered"),
});

export type FreeTechsJob = z.infer<typeof freeTechsJobSchema>;

export const getFreeTechs = defineRoute({
  id: "getFreeTechs",
  method: "get",
  path: "/v1/jobs/{jobId}/free-techs",
  tag: "jobs",
  summary:
    "Who is free for a job's time: every tech who can take jobs, free or how much they overlap and with which job, free first",
  access: "job.assign",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      jobId: z.uuid(),
      /** IANA zone of the business; "that day" follows it. */
      timeZone: z.string(),
      /** UTC. The scheduled time, or when the job was made for a "now" job. */
      start: z.iso.datetime(),
      /** Length from the job type. */
      minutes: z.int().min(1),
      /** Free first, then fewer overlap minutes, then name, then id. */
      techs: z.array(freeTechSchema),
      /** The drawer's header and Customer row (B228). */
      job: freeTechsJobSchema,
    }),
  },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
  ],
});

export type FreeTechs = z.infer<typeof getFreeTechs.response.schema>;

// Spec: agent-os/specs/2026-12-15-0025-my-schedule
/** One of the caller's own taken jobs on their "My schedule" agenda (F11). */
export const scheduleJobSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  status: z.enum(activeJobStatuses),
  urgent: z.boolean(),
  jobType: z.object({ name: z.string(), icon: z.string() }),
  address: z.string(),
  /** UTC. The scheduled time, or when the job was made for a "now" job. */
  start: z.iso.datetime(),
  /** Null for a "now" job: no reminder goes out for it. */
  scheduledAt: z.iso.datetime().nullable(),
  /** Length from the job type. */
  minutes: z.int().min(1),
  /** The start's day, `yyyy-mm-dd` in the job's business time zone. */
  day: z.iso.date(),
});

export type ScheduleJob = z.infer<typeof scheduleJobSchema>;

export const getMySchedule = defineRoute({
  id: "getMySchedule",
  method: "get",
  path: "/v1/my-schedule",
  tag: "jobs",
  summary:
    "Your own taken jobs (accepted, on the way, arrived) that start in the asked days, across every business where you work jobs, by each business time zone",
  access: "signed_in",
  noBusinessCheck:
    "Reads across the caller's businesses; the database keeps only businesses where the caller holds job.update_status, checked live, and only jobs they hold",
  query: z.object({
    from: z.iso
      .date()
      .optional()
      .describe(
        "First day, `yyyy-mm-dd` in each business time zone; leave out for each one's today",
      ),
    days: z.coerce.number().int().min(1).max(MAX_CALENDAR_DAYS).default(MAX_CALENDAR_DAYS),
  }),
  response: {
    status: 200,
    schema: z.object({
      /** Every business where the caller works jobs, by name, even with no job in these days. */
      businesses: z.array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          /** IANA zone; days follow it, never the phone's or the server's. */
          timeZone: z.string(),
          /** The business's today, `yyyy-mm-dd`. */
          today: z.iso.date(),
        }),
      ),
      /** Ordered by start, then id. */
      jobs: z.array(scheduleJobSchema),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or days is not 1 to 7" },
  ],
});

export type MySchedule = z.infer<typeof getMySchedule.response.schema>;

// Spec: agent-os/specs/2026-12-14-2130-search-filters
/** Most ids one search filter takes (techs, job types). */
export const MAX_SEARCH_IDS = 50;

/** Days in a week: 0 (Sunday) to 6 (B192 byWeekday, B266 search). */
export const WEEKDAYS = 7;

/** Hours in a day: 0 to 23 (B192 byHour, B266 search). */
export const DAY_HOURS = 24;

// Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists (B564)
/** A job's sent invoice that is not marked paid: what Mark paid needs. */
export const unpaidInvoiceSchema = z.object({
  id: z.uuid().describe("The sent version: payInvoice takes it"),
  number: z.int(),
  totalCents: z.int().describe("What the customer owes, tax too"),
});

export type UnpaidInvoice = z.infer<typeof unpaidInvoiceSchema>;

/**
 * One row of the job list and search (F10). customerName and address are null when the caller
 * may not see them: no customer.view, and not their own job from taken to close (8.6).
 */
export const jobListItemSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  number: jobNumberSchema,
  status: z.enum(jobStatuses),
  urgent: z.boolean(),
  jobType: z.object({ name: z.string(), icon: z.string() }),
  customerId: z.uuid(),
  customerName: z.string().nullable(),
  address: z.string().nullable(),
  techId: z.uuid().nullable(),
  techName: z.string().nullable(),
  start: shownStartSchema,
  plannedStart: plannedStartSchema,
  closedAt: z.iso.datetime().nullable(),
  amountCents: z.int().nullable().describe("Done jobs only, before tax"),
  taxCents: listedTax.describe("Done jobs only: the tax on top of amountCents; 0 without a rate"),
  paymentMethod: z.enum(paymentMethods).nullable().describe("Done jobs only"),
  unpaidInvoice: unpaidInvoiceSchema
    .nullable()
    .describe("Null when no sent invoice waits, and without job.close in the business"),
  notPaid,
  // Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
  imported: z.boolean().optional().describe("true: from an owner's file; its time is not known"),
});

export type JobListItem = z.infer<typeof jobListItemSchema>;

// Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580)
/** One row of searchJobs: the job list row, plus what only someone who sees every job may read. */
export const jobSearchRowSchema = jobListItemSchema.extend({
  quotedPriceCents: z
    .int()
    .nullable()
    .describe("Open jobs only; null when not set, and without job.view_all in the business"),
  notes: z
    .string()
    .nullable()
    .describe(
      "Only when customerId is asked; null without job.view_all and customer.view in the business",
    ),
});

export type JobSearchRow = z.infer<typeof jobSearchRowSchema>;

/**
 * Why a job was canceled, read from the words the apps' fixed choices save. Anything else (typed
 * text, erased) is other: the text itself is never in an answer.
 */
export const cancelKinds = [
  "customer_canceled",
  "found_someone_else",
  "customer_not_there",
  "price_too_high",
  "made_by_mistake",
  "other",
] as const;
export type CancelKind = (typeof cancelKinds)[number];

const filterCents = z.int().min(0).max(MAX_CLOSE_CENTS);

/** The filters of the job list (F10). Search and the Excel export (B27) take the same ones. */
export const jobFiltersSchema = z.object({
  businessId: z.uuid().optional().describe("Leave out for every business you are in (ADR 0010)"),
  q: searchInput
    .optional()
    .describe("Part of the customer name, phone digits, address or notes, or a job number (#1042)"),
  statuses: z.array(z.enum(jobStatuses)).min(1).max(jobStatuses.length).optional(),
  techIds: z.array(z.uuid()).min(1).max(MAX_SEARCH_IDS).optional(),
  jobTypeIds: z.array(z.uuid()).min(1).max(MAX_SEARCH_IDS).optional(),
  customerId: z.uuid().optional(),
  paymentMethods: z
    .array(z.enum(paymentMethods))
    .min(1)
    .max(paymentMethods.length)
    .optional()
    .describe("Done jobs paid this way"),
  minAmountCents: filterCents.optional().describe("Done jobs of at least this amount"),
  maxAmountCents: filterCents.optional().describe("Done jobs of at most this amount"),
  from: z.iso.datetime().optional().describe("UTC; jobs that start at or after it"),
  to: z.iso.datetime().optional().describe("UTC; jobs that start before it"),
  // B266: the This month drill-down. Spec: agent-os/specs/2026-12-18-2201-month-drilldown
  leadSources: z.array(z.enum(leadSources)).min(1).max(leadSources.length).optional(),
  weekdays: z
    .array(
      z
        .int()
        .min(0)
        .max(WEEKDAYS - 1),
    )
    .min(1)
    .max(WEEKDAYS)
    .optional()
    .describe("0 (Sunday) to 6, of the job start in each business's time zone"),
  hours: z
    .array(
      z
        .int()
        .min(0)
        .max(DAY_HOURS - 1),
    )
    .min(1)
    .max(DAY_HOURS)
    .optional()
    .describe("0 to 23, of the job start in each business's time zone"),
  doneFrom: z.iso.datetime().optional().describe("UTC; done jobs closed at or after it"),
  doneTo: z.iso.datetime().optional().describe("UTC; done jobs closed before it"),
  // B497: "See the jobs" on What got away. Spec: agent-os/specs/2026-12-23-1230-filter-cancel-reason
  cancelKinds: z
    .array(z.enum(cancelKinds))
    .min(1)
    .max(cancelKinds.length)
    .optional()
    .describe("Canceled jobs with one of these reasons"),
  canceledFrom: z.iso.datetime().optional().describe("UTC; canceled jobs closed at or after it"),
  canceledTo: z.iso.datetime().optional().describe("UTC; canceled jobs closed before it"),
  unpaid: z
    .literal(true)
    .optional()
    .describe("Only jobs closed as not paid, or with a sent invoice not marked paid"),
});

export type JobFilters = z.infer<typeof jobFiltersSchema>;

/** Checks across filter fields, for any schema built on `jobFiltersSchema`. */
export const checkJobFilters = <S extends z.ZodType<JobFilters>>(schema: S): S =>
  schema
    .refine(
      (f) =>
        f.minAmountCents === undefined ||
        f.maxAmountCents === undefined ||
        f.minAmountCents <= f.maxAmountCents,
      { path: ["maxAmountCents"], message: "Must not be below minAmountCents" },
    )
    .refine(
      (f) => f.from === undefined || f.to === undefined || Date.parse(f.from) < Date.parse(f.to),
      { path: ["to"], message: "Must be after from" },
    )
    .refine(
      (f) =>
        f.doneFrom === undefined ||
        f.doneTo === undefined ||
        Date.parse(f.doneFrom) < Date.parse(f.doneTo),
      { path: ["doneTo"], message: "Must be after doneFrom" },
    )
    .refine(
      (f) =>
        f.canceledFrom === undefined ||
        f.canceledTo === undefined ||
        Date.parse(f.canceledFrom) < Date.parse(f.canceledTo),
      { path: ["canceledTo"], message: "Must be after canceledFrom" },
    );

const jobSearchSchema = checkJobFilters(pageQuerySchema.extend(jobFiltersSchema.shape));

export type JobSearch = z.infer<typeof jobSearchSchema>;

// POST, not GET: the search text can be a phone or a name, which must stay out of URLs and logs.
export const searchJobs = defineRoute({
  id: "searchJobs",
  method: "post",
  path: "/v1/jobs/search",
  tag: "jobs",
  summary:
    "The job list with search and filters, newest start first, across your businesses or one. Every job if you see all jobs in a business, else your own. All filters must match. A tech's own closed job shows no customer name or address",
  access: "signed_in",
  noBusinessCheck:
    "Reads across the caller's businesses; a businessId filter is checked, and the database scopes each business by the caller's live actions",
  body: jobSearchSchema,
  response: {
    status: 200,
    schema: pageOf(jobSearchRowSchema).extend({
      totals: z
        .array(
          z.object({
            businessId: z.uuid(),
            jobs: z.int().min(0).describe("Jobs matching the filters, every page"),
            amountCents: z.int().describe("Sum of amounts of the matching done jobs, before tax"),
            taxCents: z.int().min(0).optional().describe("Sum of the tax on top of those amounts"),
            unpaidCents: z
              .int()
              .describe("What the matching jobs not paid yet owe: the sent invoice, else the job"),
          }),
        )
        .describe("One per business with a match; money is never added across businesses"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is wrong, minAmountCents is above maxAmountCents, from is not before to, doneFrom is not before doneTo, canceledFrom is not before canceledTo, or the cursor is broken",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller was turned off in the businessId business after the token was issued",
    },
    { status: 404, code: "not_found", when: "The caller is not in the businessId business" },
  ],
});

export type JobSearchPage = z.infer<typeof searchJobs.response.schema>;

// Spec: agent-os/specs/2026-12-22-1800-jobs-table-api (B371)
/** Why a row is under Needs you in the Jobs table: Today's reasons, and unpaid. */
export const tableReasons = [...needsYouReasons, "unpaid"] as const;

/** One row of the Jobs table: the job list row, plus what the owner sees and acts on. */
export const jobsTableRowSchema = jobListItemSchema.extend({
  day: z.iso.date().describe("The day it starts, in the business time zone"),
  quotedPriceCents: z.int().nullable().describe("Open jobs only; null when not set"),
  needsYou: z.enum(tableReasons).nullable().describe("Null when it can wait"),
  // Optional, so other lists and older apps stay as they are.
  waitingEstimateCents: z
    .int()
    .optional()
    .describe("The estimate's total, tax too. Only with estimateWaiting"),
  ...jobLateSchema.shape,
});

export type JobsTableRow = z.infer<typeof jobsTableRowSchema>;

const jobsTableSearchSchema = checkJobFilters(
  pageQuerySchema.extend(jobFiltersSchema.shape).extend({
    businessId: z.uuid(),
    number: z
      .int32()
      .min(JOB_NUMBER_START)
      .optional()
      .describe("Only the job with this number, exactly; q also finds it in a phone"),
    needsYou: z.literal(true).optional().describe("Only jobs that need you"),
    estimateWaiting: z
      .literal(true)
      .optional()
      .describe(
        "Only jobs whose estimate waits for an answer, of the last 10 sent: the Waiting row of getMoneyToActOn. A job's money is then its estimate's total",
      ),
    withUnpaid: z
      .literal(true)
      .optional()
      .describe(
        "This app knows unpaid: unpaid done jobs come under Needs you with the reason unpaid, and their money is in unpaidCents. Left out, the reasons, groups and money are as before",
      ),
  }),
);

export type JobsTableSearch = z.infer<typeof jobsTableSearchSchema>;

// POST for the same reason as searchJobs: the search text can be personal.
export const searchJobsTable = defineRoute({
  id: "searchJobsTable",
  method: "post",
  path: "/v1/jobs-table/search",
  tag: "jobs",
  summary:
    "The Jobs table of one business: jobs that need you first, then today, then the days ahead, then earlier days. Same filters as the job search; counts and money cover every page",
  access: "job.view_all",
  body: jobsTableSearchSchema,
  response: {
    status: 200,
    schema: pageOf(jobsTableRowSchema).extend({
      timeZone: z.string().describe("IANA zone of the business; days follow it"),
      today: z.iso.date().describe("The business's today"),
      groups: z
        .array(
          z.object({
            day: z.iso.date().nullable().describe("Null for the Needs you group"),
            jobs: z.int().min(1),
            totalCents: z
              .int()
              .describe("What done jobs' customers paid, tax too, plus quoted prices of open jobs"),
          }),
        )
        .describe(
          "The groups with a row on this page, in order. Each counts all its matching jobs, other pages too. A row with needsYou is in the Needs you group, any other in its day",
        ),
      totals: z.object({
        jobs: z.int().min(0).describe("Jobs matching the filters"),
        totalCents: z.int().describe("paidCents plus unpaidCents plus stillToDoCents"),
        paidCents: z
          .int()
          .describe(
            "What done jobs' customers paid, tax too; with withUnpaid, not the unpaid ones",
          ),
        unpaidCents: z
          .int()
          .describe("Unpaid invoices and jobs closed as not paid; 0 without withUnpaid"),
        stillToDoCents: z
          .int()
          .describe("Quoted prices of open jobs; with estimateWaiting their estimates' totals"),
      }),
      needsYouJobs: z
        .int()
        .min(0)
        .describe("Jobs that need you with these filters, leaving out statuses and needsYou"),
      allJobs: z.int().min(0).describe("Every job of the business, no filter"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is wrong, minAmountCents is above maxAmountCents, from is not before to, doneFrom is not before doneTo, canceledFrom is not before canceledTo, or the cursor is broken",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type JobsTablePage = z.infer<typeof searchJobsTable.response.schema>;

// Spec: agent-os/specs/2026-12-15-1025-search-extras (B153). Saved filters are the caller's own
// records in one business (product spec F10: "Saved filters ... data per business").
/** Date picks of the filter sheet, kept relative so a saved set still means "this week" later. */
export const savedDateRanges = ["this_week", "this_month", "last_month"] as const;

export type SavedDateRange = (typeof savedDateRanges)[number];

/** The sheet's picks as saved. No search text and no amounts: the sheet does not save them. */
export const savedJobFiltersSchema = z.object({
  date: z
    .enum(savedDateRanges)
    .optional()
    .describe("Turned into from and to by the business time zone"),
  statuses: z.array(z.enum(jobStatuses)).min(1).max(jobStatuses.length).optional(),
  // Stored as given and never trusted: searchJobs re-filters them (a tech sees only own jobs).
  techIds: z.array(z.uuid()).min(1).max(MAX_SEARCH_IDS).optional(),
  paymentMethods: z.array(z.enum(paymentMethods)).min(1).max(paymentMethods.length).optional(),
});

/** A set to save holds at least one pick (an empty set is the plain list). */
const newSavedJobFiltersSchema = savedJobFiltersSchema.refine(
  (f) => Object.values(f).some((value) => value !== undefined),
  { message: "Pick at least one filter" },
);

export type SavedJobFilters = z.infer<typeof savedJobFiltersSchema>;

export const savedFilterSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  name: z.string(),
  filters: savedJobFiltersSchema,
  updatedAt: z.iso.datetime(),
});

export type SavedFilter = z.infer<typeof savedFilterSchema>;

const savedFiltersNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business",
} as const;

export const listSavedFilters = defineRoute({
  id: "listSavedFilters",
  method: "get",
  path: "/v1/saved-filters",
  tag: "jobs",
  summary: "Your saved job filter sets in one business, last changed first, unpaged",
  access: "signed_in",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ savedFilters: z.array(savedFilterSchema).max(MAX_SAVED_FILTERS) }),
  },
  errors: [savedFiltersNotFound],
});

export const saveFilters = defineRoute({
  id: "saveFilters",
  method: "post",
  path: "/v1/saved-filters",
  tag: "jobs",
  summary:
    "Save a job filter set under a name in one business. Your set with the same name (case does not matter) is replaced, so sending it again answers the same",
  access: "signed_in",
  body: z.object({
    businessId: z.uuid(),
    name: cleanLine(z.string().trim().min(1).max(60)),
    filters: newSavedJobFiltersSchema,
  }),
  response: { status: 200, schema: z.object({ savedFilter: savedFilterSchema }) },
  errors: [
    savedFiltersNotFound,
    {
      status: 422,
      code: "too_many_saved_filters",
      when: "You already keep MAX_SAVED_FILTERS (20) sets in this business and the name is new",
    },
  ],
});

// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (B82, ADR 0019). POST, not GET: the
// typed address is personal data and must stay out of URLs and access logs.
const addressSessionToken = z
  .uuid()
  .describe("Made on the device for one address search; the same token on suggest and resolve");

/** One address suggestion: the vendor's place id is only a handle for resolveAddress. */
export const addressSuggestionSchema = z.object({
  placeId: z.string().describe("Pass to resolveAddress as is"),
  mainText: z.string().describe("Street line, e.g. 412 7th Ave"),
  secondaryText: z.string().nullable().describe("City, state and zip; null when none"),
  isStreet: z
    .boolean()
    .optional()
    .describe("A street with no house number in it: its place is the middle of the street"),
});

export type AddressSuggestion = z.infer<typeof addressSuggestionSchema>;

export const suggestAddresses = defineRoute({
  id: "suggestAddresses",
  method: "post",
  path: "/v1/addresses/suggest",
  tag: "jobs",
  summary: "Address suggestions for a new job while the address is typed, at most 5",
  // A tech types an address too when they add a job (B435).
  access: ["job.create", "job.add_own"],
  body: z.object({
    businessId: z.uuid(),
    text: cleanLine(z.string().trim().min(3).max(200)),
    sessionToken: addressSessionToken,
  }),
  response: {
    status: 200,
    schema: z.object({ suggestions: z.array(addressSuggestionSchema).max(5) }),
  },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    { status: 429, code: "rate_limited", when: "Too many address searches by this caller" },
    {
      status: 503,
      code: "maps_unavailable",
      when: "The address service is down or refused us. Keep typing; the address can be sent as typed",
    },
    featureOffError,
    addressSearchOffError,
  ],
});

/** The full address of a picked suggestion and where it is. */
export const resolvedAddressSchema = z.object({
  text: z.string().describe("The full address, e.g. 412 7th Ave, Brooklyn, NY 11215, USA"),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  city: z.string().nullable().describe("locality, else sublocality, else postal town"),
  postalCode: z.string().nullable(),
});

export type ResolvedAddress = z.infer<typeof resolvedAddressSchema>;

export const resolveAddress = defineRoute({
  id: "resolveAddress",
  method: "post",
  path: "/v1/addresses/resolve",
  tag: "jobs",
  summary: "The full address and its lat and lng for a picked suggestion. Ends the search session",
  access: ["job.create", "job.add_own"],
  body: z.object({
    businessId: z.uuid(),
    placeId: placeIdSchema.describe("From suggestAddresses"),
    sessionToken: addressSessionToken,
    language: z
      .enum(["en", "he"])
      .optional()
      .describe("The language the address was typed in. Not sent: English"),
  }),
  response: { status: 200, schema: z.object({ address: resolvedAddressSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or the address service does not know the place",
    },
    { status: 429, code: "rate_limited", when: "Too many address searches by this caller" },
    {
      status: 503,
      code: "maps_unavailable",
      when: "The address service is down or refused us. The suggestion text can be sent as typed",
    },
    featureOffError,
    addressSearchOffError,
  ],
});

export const jobRoutes = [
  listJobTypes,
  addJobType,
  editJobType,
  archiveJobType,
  listJobTypePercents,
  setJobTypePercent,
  createJob,
  addOwnJob,
  undoOwnJob,
  moveJobStatus,
  closeJob,
  markJobPaid,
  correctJobAmount,
  previewJobCorrection,
  setJobPercent,
  previewJobPercent,
  cancelJob,
  doJobNow,
  editJob,
  getJobWork,
  removeNextTimeNote,
  setJobSource,
  giveThanks,
  listMyThanks,
  markThanksSeen,
  getCanceledJob,
  getJobDetail,
  getJobHistory,
  getJobMoney,
  getBoard,
  getCalendar,
  getFreeTechs,
  getMySchedule,
  searchJobs,
  searchJobsTable,
  listSavedFilters,
  saveFilters,
  suggestAddresses,
  resolveAddress,
] as const;
