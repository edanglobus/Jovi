// Dispatch routes: send a job to techs, the tech's redacted offer, accept, decline, direct assign.
// Spec: agent-os/specs/2026-12-14-0020-offer-accept, availability: 2026-12-14-2350-quiet-hours,
// who is unavailable: 2026-12-15-0800-unavailable-mark, hand back: 2026-12-15-1025-hand-back,
// take back: 2026-12-15-1947-take-back-job, pull back: 2026-12-18-1600-undo-job-sent,
// resend to picked techs: 2026-12-20-2033-resend-pick-techs,
// only free techs: 2026-12-23-1120-offers-free-techs-only,
// who is free later: 2026-12-23-2115-who-is-free-later
import { z } from "zod";
import { jobContactSchema } from "./customers";
import { jobSchema, offUntilSchema } from "./jobs";
import { defineRoute } from "./route";
import { linesInput } from "./text-inputs";

const jobParams = z.object({ jobId: z.uuid() });
const noOffer = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business or has no offer",
} as const;

// canceled: the owner canceled the job before anyone took it (B66). handed_back: the tech gave
// the accepted job back (B115); it is not offered to them again.
export const offerStates = [
  "open",
  "declined",
  "accepted",
  "taken",
  "canceled",
  "handed_back",
] as const;
export type OfferState = (typeof offerStates)[number];

export const offerSchema = z.object({
  techId: z.uuid(),
  sentAt: z.iso.datetime(),
  state: z.enum(offerStates),
});

/** What a tech keeps, before parts nobody typed yet. The split is the close's (B898). */
const offerMoney = {
  priceCents: z
    .int()
    .nullable()
    .describe(
      "What the customer was told, before tax. Null: no price yet, or the offer is not open",
    ),
  keepPercent: z
    .int()
    .nullable()
    .describe(
      "Your own percent of this job, 100 for an owner's own. Null when the offer is not open",
    ),
  keepCents: z
    .int()
    .nullable()
    .describe("What is yours of the price, after the parts typed so far. Null with no price"),
  usualKeep: z
    .object({ fromCents: z.int(), toCents: z.int() })
    .nullable()
    .describe(
      "With no price: what your percent usually leaves on this job type, opened to the next $5. Null with a price, or with fewer than 5 past jobs",
    ),
};

/** What a tech sees before accepting (F2). Never the address, notes, custom fields or customer. */
export const offerViewSchema = z.object({
  jobId: z.uuid(),
  businessId: z.uuid(),
  jobType: z.object({ name: z.string(), icon: z.string() }),
  urgent: z.boolean(),
  scheduledAt: z.iso.datetime().nullable().describe("UTC; null = now"),
  sentAt: z.iso.datetime(),
  state: z.enum(offerStates),
  area: z
    .string()
    .nullable()
    .describe("The job's city, else ZIP; null when the address was typed, not picked"),
  ...offerMoney,
});

/** An API from before B898 says nothing about the money. */
const offerViewReads = offerViewSchema.extend({
  priceCents: offerMoney.priceCents.default(null),
  keepPercent: offerMoney.keepPercent.default(null),
  keepCents: offerMoney.keepCents.default(null),
  usualKeep: offerMoney.usualKeep.default(null),
});

export type OfferView = z.infer<typeof offerViewSchema>;

/** Who a send leaves out by itself (B501). free: busy techs too, by the getFreeTechs overlap rule. */
export const offerFilters = ["free", "taking_offers"] as const;
export type OfferFilter = (typeof offerFilters)[number];

/** Why a tech got no offer in a send with `only`. The first that fits, in this order. */
export const offerSkipReasons = ["not_a_tech", "answered", "busy", "unavailable"] as const;
export type OfferSkipReason = (typeof offerSkipReasons)[number];

export const skippedTechSchema = z.object({
  techId: z.uuid(),
  reason: z
    .enum(offerSkipReasons)
    .describe(
      "not_a_tech: not an active member who can accept. answered: declined this job or gave it back. busy: has a job at that time (only free). unavailable: takes no offers now",
    ),
});
export type SkippedTech = z.infer<typeof skippedTechSchema>;

export const sendOffers = defineRoute({
  id: "sendOffers",
  method: "post",
  path: "/v1/jobs/{jobId}/offers",
  tag: "dispatch",
  summary: "Send a new or offered job to some techs, or to everyone who can accept",
  access: "job.assign",
  // B698: a repeat with the same key pushes nobody again and answers the job and offers as they are now.
  idempotent: "optional",
  params: jobParams,
  body: z.object({
    businessId: z.uuid(),
    techIds: z
      .array(z.uuid())
      .min(1)
      .max(50)
      .optional()
      .describe(
        "Leave out to send to everyone in the business who can accept, except you. Listed: only these techs; one who already holds an open offer gets it again (new sentAt and a new push), unless it was sent less than 1 minute ago",
      ),
    only: z
      .enum(offerFilters)
      .optional()
      .describe(
        "Skip techs instead of refusing the list. free: only techs with no other job at this job's time who take offers. taking_offers: busy techs too. Leave out: one listed tech who can't get an offer refuses the whole send",
      ),
  }),
  response: {
    status: 201,
    schema: z.object({
      job: jobSchema,
      offers: z.array(offerSchema).describe("Every offer of the job, from earlier sends too"),
      askedTechIds: z
        .array(z.uuid())
        .describe("Techs of this send who hold an open offer now; sorted"),
      skipped: z
        .array(skippedTechSchema)
        .describe(
          "Techs this send left out and why; sorted by techId. Always empty without only. A tech you didn't list who takes no offers is named only to a caller with job.view_all",
        ),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is wrong, or a tech is not an active member who can accept, or is unavailable (path techIds.<n>). With only, such a tech is skipped instead",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
    {
      status: 409,
      code: "job_not_open",
      when: "The job is already accepted, done or canceled",
    },
    {
      status: 409,
      code: "no_techs",
      when: "No one is left to ask: sent to everyone but no one else who can accept is available, or only skipped every tech. Nothing is saved",
    },
  ],
});

export const assignJob = defineRoute({
  id: "assignJob",
  method: "post",
  path: "/v1/jobs/{jobId}/assign",
  tag: "dispatch",
  summary:
    "Give a new or offered job straight to one person, with no accept step. The person is notified unless they are the caller",
  access: "job.assign",
  params: jobParams,
  body: z.object({
    businessId: z.uuid(),
    techId: z.uuid().describe('Your own id is "I\'ll take it"'),
    allowOverlap: z
      .boolean()
      .default(false)
      .describe("Send true after the owner saw the overlap warning"),
  }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      techNotified: z
        .boolean()
        .describe("true when the person who got the job got a job_changed notification"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is wrong, or the tech is not an active member who can accept (path techId)",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
    {
      status: 409,
      code: "job_not_open",
      when: "The job is already accepted, done or canceled",
    },
    {
      status: 409,
      code: "tech_busy",
      when: "The tech has another taken job whose time overlaps this one and allowOverlap is not true. details lists each (path busyJobIds, message = job id)",
    },
  ],
});

export const getOffer = defineRoute({
  id: "getOffer",
  method: "get",
  path: "/v1/jobs/{jobId}/offer",
  tag: "dispatch",
  summary:
    "The caller's offer for a job: job type, urgency, time, town, price and what they keep. Never the street, the notes or the customer",
  access: "job.accept",
  params: jobParams,
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ offer: offerViewSchema }),
    reads: z.object({ offer: offerViewReads }),
  },
  errors: [noOffer],
});

// Spec: agent-os/specs/2026-12-15-1140-offer-area
/** Where the phone is, sent in the body so it stays out of URLs and logs. Never saved. */
export const phonePointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** B376: the offers on top of a tech's Today. */
export const listMyOffers = defineRoute({
  id: "listMyOffers",
  method: "get",
  path: "/v1/my-offers",
  tag: "dispatch",
  summary:
    "Your own open offers, newest sent first, across every business where you can accept jobs. Same fields as getOffer",
  access: "signed_in",
  noBusinessCheck:
    "Reads across the caller's businesses; the database keeps only businesses where the caller holds job.accept, checked live, and only offers sent to them",
  response: {
    status: 200,
    schema: z.object({ offers: z.array(offerViewSchema) }),
    reads: z.object({ offers: z.array(offerViewReads) }),
  },
  errors: [],
});

export const measureOfferDistance = defineRoute({
  id: "measureOfferDistance",
  method: "post",
  path: "/v1/jobs/{jobId}/offer/distance",
  tag: "dispatch",
  summary: "About how far the offered job is from the phone, in a straight line. Not saved",
  access: "job.accept",
  params: jobParams,
  body: z.object({ businessId: z.uuid(), from: phonePointSchema }),
  response: {
    status: 200,
    schema: z.object({
      miles: z
        .number()
        .min(0)
        .nullable()
        .describe("Straight line, rounded to 0.5 mi; null when the job has no picked address"),
    }),
  },
  errors: [
    { ...noOffer, when: "The caller is not in the business or has no open offer" },
    { status: 429, code: "rate_limited", when: "Too many measures of this job by this caller" },
  ],
});

export const acceptOffer = defineRoute({
  id: "acceptOffer",
  method: "post",
  path: "/v1/jobs/{jobId}/accept",
  tag: "dispatch",
  summary: "Accept an offer. The first to accept wins and gets the address and the customer",
  access: "job.accept",
  params: jobParams,
  body: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ job: jobSchema, customer: jobContactSchema }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, has no offer, declined it, or the job was canceled",
    },
    {
      status: 409,
      code: "job_taken",
      when: "Someone else accepted first, or the job was assigned",
    },
  ],
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B898)
/** How long after the accept the API still takes an undo. The app shows Undo for a shorter time. */
export const UNDO_ACCEPT_SECONDS = 30;

export const undoAccept = defineRoute({
  id: "undoAccept",
  method: "post",
  path: "/v1/jobs/{jobId}/accept/undo",
  tag: "dispatch",
  summary:
    "Undo your accept, until 30 seconds after it: the offer is open again for you and the others who had it. The office is told. A repeat answers the same",
  access: "job.accept",
  params: jobParams,
  body: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({ offer: offerViewSchema }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or did not take this job from an offer. An offer that is open already is answered as it is",
    },
    {
      status: 409,
      code: "undo_too_late",
      when: "30 seconds passed, or the job moved on. Nothing changes; giving the job back still works",
    },
  ],
});

export const declineOffer = defineRoute({
  id: "declineOffer",
  method: "post",
  path: "/v1/jobs/{jobId}/decline",
  tag: "dispatch",
  summary: "Decline an offer (\"Can't\"). It can't be accepted after",
  access: "job.accept",
  params: jobParams,
  body: z.object({ businessId: z.uuid() }),
  response: { status: 204 },
  errors: [
    noOffer,
    {
      status: 409,
      code: "offer_answered",
      when: "The offer was already accepted, declined, taken or canceled",
    },
  ],
});

/** F17: an unavailable tech gets no offers in that business. */
export const availabilitySchema = z.object({
  available: z.boolean().describe("false: no new offers in this business until turned on again"),
});
export type Availability = z.infer<typeof availabilitySchema>;

const badAvailabilityInput = {
  status: 400,
  code: "validation_failed",
  when: "businessId is not a UUID, or available is not true or false",
} as const;

const notInBusiness = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business",
} as const;

export const getAvailability = defineRoute({
  id: "getAvailability",
  method: "get",
  path: "/v1/availability",
  tag: "dispatch",
  summary: "Whether you get new job offers in one business",
  access: "job.accept",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ availability: availabilitySchema }) },
  errors: [badAvailabilityInput, notInBusiness],
});

export const setAvailability = defineRoute({
  id: "setAvailability",
  method: "put",
  path: "/v1/availability",
  tag: "dispatch",
  summary: "Turn new job offers to you on or off in one business. Open offers stay",
  access: "job.accept",
  body: z.object({ businessId: z.uuid(), available: z.boolean() }),
  response: { status: 200, schema: z.object({ availability: availabilitySchema }) },
  errors: [badAvailabilityInput, notInBusiness],
});

/** B149: the office sees which techs turned new offers off in its own business. */
export const listUnavailableTechs = defineRoute({
  id: "listUnavailableTechs",
  method: "get",
  path: "/v1/unavailable-techs",
  tag: "dispatch",
  summary:
    "Techs of one business who turned new job offers off there (the board and send picker mark them)",
  access: "job.view_all",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      techIds: z
        .array(z.uuid())
        .describe("Active members who can take jobs and are unavailable in this business; sorted"),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId is not a UUID" },
    notInBusiness,
  ],
});

/** One tech at a chosen time. No name, clash, job or address: the time alone answers who is free. */
export const techFreeAtSchema = z.object({
  techId: z.uuid(),
  isFree: z
    .boolean()
    .describe(
      "No other taken job overlaps the time, by the assignJob rule, and they are not off that day",
    ),
  freeUntil: z.iso
    .datetime()
    .nullable()
    .describe(
      "UTC. Earliest start of the tech's jobs that business day, after the start; null when there is none, or not free",
    ),
  takesOffers: z
    .boolean()
    .nullable()
    .describe("false: turned new offers off now. Null without job.view_all"),
  offUntil: offUntilSchema,
});
export type TechFreeAt = z.infer<typeof techFreeAtSchema>;

/** B499: who is free at a time before the job exists. Only shown: sendOffers and assignJob decide. */
export const listTechsFreeAt = defineRoute({
  id: "listTechsFreeAt",
  method: "get",
  path: "/v1/free-techs",
  tag: "dispatch",
  summary:
    "Who is free at a time before the job exists: every tech who can take jobs, except you. sendOffers and assignJob check again",
  access: "job.assign",
  query: z.object({
    businessId: z.uuid(),
    // Postgres has no year 0: it would answer a 500.
    start: z.iso
      .datetime()
      .refine((value) => !value.startsWith("0000"), "No year 0")
      .describe("UTC. When the job would start"),
    minutes: z.coerce.number().int().min(5).max(1440).describe("The job's length"),
  }),
  response: {
    status: 200,
    schema: z.object({ techs: z.array(techFreeAtSchema).describe("Sorted by techId") }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId is not a UUID, start is not a UTC time, or minutes is not a whole number from 5 to 1440",
    },
    notInBusiness,
  ],
});

/** Most characters in a hand-back reason, as in a cancel reason. */
export const MAX_HAND_BACK_REASON = 300;

/** B115: the tech who holds a job gives it back before arriving; it goes back to Unassigned. */
export const handBackJob = defineRoute({
  id: "handBackJob",
  method: "post",
  path: "/v1/jobs/{jobId}/hand-back",
  tag: "dispatch",
  summary:
    "Give back a job you hold before you arrive, with a reason. It goes back to Unassigned and the office is notified",
  access: "job.accept",
  idempotent: true,
  params: jobParams,
  body: z.object({
    businessId: z.uuid(),
    reason: linesInput(MAX_HAND_BACK_REASON).min(1),
  }),
  response: { status: 204 },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId or jobId is not a UUID, or the reason is empty, longer than 300 characters, or has a control character other than a tab or line break, or half a surrogate pair",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, no such job, or the caller does not hold the job",
    },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is arrived, done or canceled (only an accepted or on the way job is given back)",
    },
  ],
});

/** B109, B234: the office takes a job from its tech, to Unassigned or straight to someone else. */
export const takeBackJob = defineRoute({
  id: "takeBackJob",
  method: "post",
  path: "/v1/jobs/{jobId}/take-back",
  tag: "dispatch",
  summary:
    "Take an accepted, on the way or arrived job from its tech, to Unassigned or straight to another person. The old tech is notified, and the new one too",
  access: "job.assign",
  params: jobParams,
  body: z.object({
    businessId: z.uuid(),
    techId: z
      .uuid()
      .optional()
      .describe('Leave out to put the job under Unassigned. Your own id is "I\'ll take it"'),
    allowOverlap: z
      .boolean()
      .default(false)
      .describe("Send true after the owner saw the overlap warning"),
  }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      techNotified: z.boolean().describe("true when the old tech got a job_changed notification"),
      newTechNotified: z
        .boolean()
        .describe("true when the person who got the job got a job_changed notification"),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is wrong, or the tech is not an active member who can accept (path techId)",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is offered, done or canceled, or new while a techId is sent (use assign)",
    },
    {
      status: 409,
      code: "tech_busy",
      when: "The new tech has another taken job whose time overlaps this one and allowOverlap is not true. details lists each (path busyJobIds, message = job id)",
    },
  ],
});

/** B233: Undo on the "Job sent" toast. Pulls the offers or the assignment back, no reason. */
export const pullBackJob = defineRoute({
  id: "pullBackJob",
  method: "post",
  path: "/v1/jobs/{jobId}/pull-back",
  tag: "dispatch",
  summary:
    "Undo a send: pull the open offers back, or take the job from the tech who just took it. It goes back to Unassigned, with no cancel and no reason",
  access: "job.assign",
  params: jobParams,
  body: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      job: jobSchema,
      techNotified: z
        .boolean()
        .describe("true when a tech who had taken the job got a job_changed notification"),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or jobId is not a UUID" },
    { status: 404, code: "not_found", when: "The caller is not in the business, or no such job" },
    {
      status: 409,
      code: "illegal_status_change",
      when: "The job is arrived, done or canceled",
    },
  ],
});

export const dispatchRoutes = [
  sendOffers,
  assignJob,
  getOffer,
  listMyOffers,
  measureOfferDistance,
  acceptOffer,
  undoAccept,
  declineOffer,
  getAvailability,
  setAvailability,
  listUnavailableTechs,
  listTechsFreeAt,
  handBackJob,
  takeBackJob,
  pullBackJob,
] as const;
