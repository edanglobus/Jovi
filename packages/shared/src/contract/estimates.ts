// Estimates (light F16, B332): priced lines sent to the customer before the work. A sent copy
// is frozen; a fix is a new version with the same number. The customer approves or declines by
// the email link (page and email: B333); the approved subtotal and tax rate become
// the job's price and rate (B718).
// Spec: agent-os/specs/2026-12-22-1400-estimates
import { z } from "zod";
import { MAX_CLOSE_CENTS } from "../constants/limits";
import { passedJobRefusal } from "./passed-job-refusal";
import { defineRoute } from "./route";
import { cleanLine, linesInput } from "./text-inputs";

/** Limits the estimate screens check too, so the person sees the rule before saving. */
export const estimateLimits = {
  maxLines: 50,
  lineTextMaxChars: 200,
  maxQuantity: 999,
  /** One unit's price and the whole total: same cap as a job's quoted price. */
  maxCents: MAX_CLOSE_CENTS,
  /** 10000 basis points = 100%. 8.25% is 825. */
  maxTaxBasisPoints: 10_000,
  noteMaxChars: 1000,
  minValidDays: 1,
  maxValidDays: 365,
  defaultValidDays: 30,
} as const;

/** Shown to people as E-1001. Counts up per business from 1001, like job numbers. */
export const ESTIMATE_NUMBER_PREFIX = "E-";

/**
 * What the estimate is now. `expired` is read live (sent and past validUntil, never stored);
 * `replaced` is a sent copy whose next version was sent.
 */
export const estimateStatuses = [
  "draft",
  "sent",
  "approved",
  "declined",
  "expired",
  "replaced",
] as const;
export type EstimateStatus = (typeof estimateStatuses)[number];

// Control characters would break the email and page lines. The note may hold new lines and tabs;
// a line's text holds none.
export const estimateLineInputSchema = z.object({
  text: cleanLine(z.string().trim().min(1).max(estimateLimits.lineTextMaxChars)).describe(
    "What the line is, e.g. Rekey cylinder",
  ),
  quantity: z.int().min(1).max(estimateLimits.maxQuantity),
  unitCents: z.int().min(0).max(estimateLimits.maxCents).describe("Price of one, in cents"),
});
export type EstimateLineInput = z.infer<typeof estimateLineInputSchema>;

/** Priced lines a person sends: estimates and invoices (B335) take the same ones. */
export const pricedLinesInput = z.array(estimateLineInputSchema).max(estimateLimits.maxLines);
export const taxBasisPoints = z
  .int()
  .min(0)
  .max(estimateLimits.maxTaxBasisPoints)
  .describe("Tax rate in basis points: 825 is 8.25%");
const validDays = z
  .int()
  .min(estimateLimits.minValidDays)
  .max(estimateLimits.maxValidDays)
  .describe("Days the price holds once sent");
export const customerNote = linesInput(estimateLimits.noteMaxChars).describe(
  "Note to the customer; empty clears it",
);

export const estimateLineSchema = z.object({
  text: z.string(),
  quantity: z.int(),
  unitCents: z.int(),
  totalCents: z.int().describe("quantity x unitCents"),
});

/** What a decision can be: by the customer's email link, or marked by hand (B385). */
export const estimateDecisions = ["approved", "declined"] as const;
export type EstimateDecision = (typeof estimateDecisions)[number];

/** How the customer told the business, when a person marks the decision by hand. */
export const handDecisionWays = ["phone", "in_person", "message"] as const;
export type HandDecisionWay = (typeof handDecisionWays)[number];

/** How a decision was made: the customer's own email link, or one of the ways by hand. */
export const estimateDecidedHow = ["email_link", ...handDecisionWays] as const;
export type EstimateDecidedHow = (typeof estimateDecidedHow)[number];

export const estimateSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  jobId: z.uuid(),
  number: z.int().describe("Shown as E-<number>; the same on every version"),
  version: z.int().min(1),
  previousVersionId: z.uuid().nullable(),
  status: z.enum(estimateStatuses),
  lines: z.array(estimateLineSchema),
  subtotalCents: z.int(),
  taxBasisPoints: z.int(),
  taxCents: z.int().describe("subtotal x rate, rounded half up to a cent"),
  totalCents: z.int(),
  validDays: z.int(),
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  sentAt: z.iso.datetime().nullable(),
  validUntil: z.iso.datetime().nullable().describe("sentAt + validDays; null if it was never sent"),
  emailFailedAt: z.iso
    .datetime()
    .nullable()
    .describe(
      "When its last email failed for good: the provider refused it, or every try failed. Null while it is being tried, once it goes out, after resendEstimate (until that fails too), and once the customer can't answer any more (decided, expired, replaced, job closed). Always null to a technician who added the job: the owner sees it (B532)",
    ),
  emailWaitsUntil: z.iso
    .datetime()
    .nullable()
    .describe(
      "When today's email limit holds its last email back: it goes out by itself after this time, so offer no resend. Null when nothing waits, and once that time has passed. Always null to a technician who added the job (B525)",
    ),
  emailChanged: z
    .boolean()
    .describe(
      "True when the customer's saved email is not the one it was last emailed to, so the link in that email is closed: offer resendEstimate, or adding an email when it was removed. False once the customer can't answer any more, and always to a technician who added the job (B532)",
    ),
  decidedAt: z.iso.datetime().nullable().describe("When it was approved or declined"),
  decidedHow: z.enum(estimateDecidedHow).nullable().describe("null until it is decided"),
  decidedBy: z
    .uuid()
    .nullable()
    .describe("The person who marked it by hand; null for the email link or until decided"),
});
export type Estimate = z.infer<typeof estimateSchema>;

// Exactly what the answers hold (milliseconds). Postgres has no year 0.
export const seenUpdatedAt = z.iso
  .datetime({ precision: 3 })
  .refine((value) => !value.startsWith("0000"), "No year 0");
/** For a write that would go over, or send, what another person saved meanwhile (B486). */
const draftUpdatedAt = seenUpdatedAt
  .optional()
  .describe(
    "The estimate's updatedAt as the person saw it, unchanged. The app always sends it; left out, a change by someone else is not noticed",
  );

const estimateAnswer = z.object({ estimate: estimateSchema });

const notFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or no such estimate or job they can price",
} as const;
const jobClosed = {
  status: 409,
  code: "job_closed",
  when: "The job is done or canceled: its price is settled",
} as const;
const estimateChanged = {
  status: 409,
  code: "estimate_changed",
  when: "The estimate changed after updatedAt: read it again",
} as const;
const totalTooLarge = {
  status: 422,
  code: "total_too_large",
  when: "The total with tax is above the highest job price",
} as const;

const noCustomerEmail = {
  status: 422,
  code: "no_customer_email",
  when: "The job's customer has no email to send the estimate to",
} as const;
const noBusinessAddress = {
  status: 422,
  code: "no_business_address",
  when: "The business has no postal address, which every customer email must show",
} as const;
/** sendEstimate and resendEstimate both email the customer, so they share the count. */
const tooManyEmails = {
  status: 429,
  code: "rate_limited",
  when: "Too many estimate emails in an hour, sends and resends together: for this job (all versions), to this address or by this caller. Nothing was sent. Retry-After says when to try again; a repeat of an Idempotency-Key does not count",
} as const;

// Spec: agent-os/specs/2026-12-22-1400-estimates
export const createEstimate = defineRoute({
  id: "createEstimate",
  method: "post",
  path: "/v1/jobs/{jobId}/estimates",
  tag: "jobs",
  summary:
    "Start the job's estimate as a draft with its number. A job has one estimate; fix a sent one with reviseEstimate",
  // Who may close (price) the job may price it first: the owner any job, a tech their own.
  access: "job.close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    lines: pricedLinesInput.default([]),
    taxBasisPoints: taxBasisPoints.default(0),
    validDays: validDays.default(estimateLimits.defaultValidDays),
    note: customerNote.optional(),
  }),
  response: { status: 201, schema: estimateAnswer },
  errors: [
    notFound,
    jobClosed,
    { status: 409, code: "estimate_exists", when: "The job already has an estimate" },
    totalTooLarge,
    passedJobRefusal,
  ],
});

// Spec: agent-os/specs/2026-12-22-1400-estimates
export const getJobEstimate = defineRoute({
  id: "getJobEstimate",
  method: "get",
  path: "/v1/jobs/{jobId}/estimate",
  tag: "jobs",
  summary: "The job's estimate: its newest version",
  access: "job.close",
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: estimateAnswer },
  errors: [
    { ...notFound, when: "Not in the business, no such job they can price, or no estimate yet" },
  ],
});

// Spec: agent-os/specs/2026-12-22-1400-estimates
export const getEstimate = defineRoute({
  id: "getEstimate",
  method: "get",
  path: "/v1/estimates/{estimateId}",
  tag: "jobs",
  summary: "One version of an estimate, older ones too (previousVersionId walks back)",
  access: "job.close",
  params: z.object({ estimateId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: estimateAnswer },
  errors: [notFound],
});

// Specs: agent-os/specs/2026-12-22-1400-estimates, 2026-12-23-0320-estimate-changed-check
export const editEstimate = defineRoute({
  id: "editEstimate",
  method: "patch",
  path: "/v1/estimates/{estimateId}",
  tag: "jobs",
  summary: "Change a draft. Sent things are frozen. lines, when given, replace all lines",
  access: "job.close",
  params: z.object({ estimateId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    lines: pricedLinesInput.optional(),
    taxBasisPoints: taxBasisPoints.optional(),
    validDays: validDays.optional(),
    note: customerNote.optional(),
    updatedAt: draftUpdatedAt,
  }),
  response: { status: 200, schema: estimateAnswer },
  errors: [
    notFound,
    jobClosed,
    { status: 409, code: "estimate_frozen", when: "The estimate is not a draft" },
    {
      status: 409,
      code: "estimate_approved",
      when: "Another version is approved: its total is the job's price",
    },
    estimateChanged,
    totalTooLarge,
  ],
});

// Specs: agent-os/specs/2026-12-22-1400-estimates, 2026-12-23-0320-estimate-changed-check,
// 2026-12-23-1332-estimate-approve-page
export const sendEstimate = defineRoute({
  id: "sendEstimate",
  method: "post",
  path: "/v1/estimates/{estimateId}/send",
  tag: "jobs",
  summary:
    "Freeze a draft and send it: sets sentAt and validUntil, the version it fixes becomes replaced, and the customer gets an email with a link to approve or decline",
  access: "job.close",
  idempotent: true,
  params: z.object({ estimateId: z.uuid() }),
  body: z.object({ businessId: z.uuid(), updatedAt: draftUpdatedAt }),
  response: { status: 200, schema: estimateAnswer },
  errors: [
    notFound,
    jobClosed,
    { status: 409, code: "estimate_frozen", when: "The estimate is not a draft" },
    {
      status: 409,
      code: "estimate_approved",
      when: "Another version is approved: its total is the job's price",
    },
    estimateChanged,
    { status: 422, code: "no_lines", when: "The estimate has no lines" },
    noCustomerEmail,
    noBusinessAddress,
    tooManyEmails,
  ],
});

// Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
export const resendEstimate = defineRoute({
  id: "resendEstimate",
  method: "post",
  path: "/v1/estimates/{estimateId}/resend",
  tag: "jobs",
  summary:
    "Email a sent estimate again, to the customer's saved email now, when its last email failed (emailFailedAt) or that email changed since (emailChanged). Else no second email goes out, also while one waits for the next day (emailWaitsUntil), and it answers the estimate as it is. Lines, price and validUntil stay",
  access: "job.close",
  idempotent: true,
  params: z.object({ estimateId: z.uuid() }),
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: estimateAnswer },
  errors: [
    notFound,
    jobClosed,
    { status: 409, code: "estimate_draft", when: "The estimate is a draft: send it first" },
    { status: 409, code: "estimate_replaced", when: "A newer version was sent: resend that one" },
    { status: 409, code: "already_decided", when: "This or another version was decided already" },
    {
      status: 409,
      code: "estimate_expired",
      when: "Its price is not valid any more: make a new version",
    },
    noCustomerEmail,
    noBusinessAddress,
    tooManyEmails,
  ],
});

// Spec: agent-os/specs/2026-12-22-1400-estimates
export const reviseEstimate = defineRoute({
  id: "reviseEstimate",
  method: "post",
  path: "/v1/estimates/{estimateId}/revise",
  tag: "jobs",
  summary:
    "Fix a sent, declined or expired estimate: a new draft version with the same number and a copy of its lines. The sent copy stays as it was until the new one is sent",
  access: "job.close",
  idempotent: true,
  params: z.object({ estimateId: z.uuid() }),
  body: z.object({ businessId: z.uuid() }),
  response: { status: 201, schema: estimateAnswer },
  errors: [
    notFound,
    jobClosed,
    { status: 409, code: "estimate_draft", when: "The estimate is a draft: edit it instead" },
    { status: 409, code: "estimate_approved", when: "This or another version is approved already" },
    { status: 409, code: "not_newest", when: "A newer version exists: revise that one" },
  ],
});

// Specs: agent-os/specs/2026-12-22-2100-estimate-by-hand, 2026-12-23-0003-estimate-seen-version
export const decideEstimateByHand = defineRoute({
  id: "decideEstimateByHand",
  method: "post",
  path: "/v1/estimates/{estimateId}/decide",
  tag: "jobs",
  summary:
    "Mark a draft, sent or expired estimate approved or declined for the customer, who said so by phone, in person or in a message. Freezes a draft, emails nothing, needs no customer email. Approved: its subtotal becomes the job's quoted price, for good, and its tax rate the job's",
  // Only someone who sees every job (the owner); the database also asks for job.close, live.
  access: "job.view_all",
  idempotent: true,
  params: z.object({ estimateId: z.uuid() }),
  body: z.object({
    businessId: z.uuid(),
    decision: z.enum(estimateDecisions),
    how: z.enum(handDecisionWays).describe("How the customer told the business"),
    totalCents: z
      .int()
      .min(0)
      .max(estimateLimits.maxCents)
      .describe("The total the person saw and the customer answered to"),
    updatedAt: seenUpdatedAt
      .optional()
      .describe(
        "The estimate's updatedAt as the person saw it, unchanged. The app always sends it; left out, only the total is checked",
      ),
  }),
  response: { status: 200, schema: estimateAnswer },
  errors: [
    notFound,
    jobClosed,
    {
      status: 409,
      code: "already_decided",
      when: "It was decided the other way, or another version is approved. The same decision again answers the first",
    },
    {
      status: 409,
      code: "estimate_replaced",
      when: "A newer version took its place: decide that one",
    },
    {
      status: 409,
      code: "total_changed",
      when: "The estimate's total is not totalCents: read it again",
    },
    {
      status: 409,
      code: "estimate_changed",
      when: "The total is the same, but the estimate changed after updatedAt: read it again",
    },
    { status: 422, code: "no_lines", when: "The estimate has no lines" },
  ],
});

export const estimateRoutes = [
  createEstimate,
  getJobEstimate,
  getEstimate,
  editEstimate,
  sendEstimate,
  resendEstimate,
  reviseEstimate,
  decideEstimateByHand,
] as const;

// Here, not with the insights: a link to these jobs is read on every web page.
/** How many of the last sent estimates are counted, one per job. */
export const MAX_ESTIMATES_COUNTED = 10;
