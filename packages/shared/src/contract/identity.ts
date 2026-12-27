// Identity routes: businesses, people, roles, invites.
// Specs: agent-os/specs/2026-12-13-1900-owner-onboarding, 2026-12-13-2005-tech-invites,
// 2026-12-13-2205-disable-tech, 2026-12-14-2030-sms-code-limits, 2026-12-14-2350-business-details,
// 2026-12-15-0510-login-without-sms, 2026-12-13-0840-login (B37)
import { z } from "zod";
import { DEFAULT_TECH_PERCENT } from "../constants/limits";
import { addressSearchOffError, featureOffError, paidFeatureSchema } from "../paid-features";
import { phoneSchema } from "../phone";
import { tradePackKeys } from "../trade-packs";
import { customerEmailSchema } from "./customers";
import { taxBasisPoints } from "./estimates";
import { jobTypeSchema, WEEKDAYS } from "./jobs";
import { defineRoute } from "./route";
import { cleanLine } from "./text-inputs";

/** True for an IANA time zone name the runtime knows ("America/New_York"). */
export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    // Intl also takes offsets ("+05:00"); a business needs a named zone for daylight saving.
    return /^[A-Za-z]/.test(name);
  } catch {
    return false;
  }
}

export const businessSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  timeZone: z.string(),
  defaultTechPercent: z.int().min(0).max(100),
});

export type Business = z.infer<typeof businessSchema>;

export const createBusiness = defineRoute({
  id: "createBusiness",
  method: "post",
  path: "/v1/businesses",
  tag: "identity",
  summary:
    "Create a business: the caller becomes its owner and the trade pack's job types are loaded. Sending the same id again answers the saved business. Refresh the session after it, so the token holds the business",
  access: "signed_in",
  noBusinessCheck: "The caller has no business yet: this call makes one and its owner",
  body: z.object({
    id: z.uuid().describe("Made on the device (UUIDv7)"),
    name: cleanLine(z.string().trim().min(1).max(80)),
    timeZone: z.string().refine(isTimeZone, "Unknown time zone").describe("IANA name"),
    tradePack: z.enum(tradePackKeys).describe("The first one stays (B537), unless it was other"),
    defaultTechPercent: z.int().min(0).max(100).default(DEFAULT_TECH_PERCENT),
  }),
  response: {
    status: 201,
    schema: z.object({ business: businessSchema, jobTypes: z.array(jobTypeSchema) }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "The database does not know the time zone name",
    },
    { status: 409, code: "business_id_taken", when: "Another person's business has this id" },
    { status: 409, code: "phone_not_verified", when: "The caller has no verified login phone" },
    {
      status: 409,
      code: "business_limit_reached",
      when: "The caller already owns 5 live businesses (a retry of a saved id still answers existing)",
    },
    {
      status: 409,
      code: "phone_taken",
      when: "Another live person already holds the caller's verified phone",
    },
  ],
});

/** The business's postal address in parts, for receipts and the email footer (issue #171). */
export const businessAddressSchema = z.object({
  street: z.string(),
  unit: z.string().nullable().describe("Suite or unit, or null"),
  city: z.string(),
  region: z.string().describe("State or region"),
  postalCode: z.string().describe("ZIP or postal code"),
  country: z.string().describe("ISO 3166-1 alpha-2, such as US"),
});

export type BusinessAddress = z.infer<typeof businessAddressSchema>;

/** What the owner sends: the whole address, never one part, so no half address is saved. */
export const businessAddressInput = z.object({
  street: cleanLine(z.string().trim().min(1).max(200)),
  unit: cleanLine(z.string().trim().max(50))
    .nullable()
    .optional()
    .describe("Blank or null: no unit"),
  city: cleanLine(z.string().trim().min(1).max(100)),
  region: cleanLine(z.string().trim().min(1).max(100)).describe("State or region"),
  postalCode: cleanLine(z.string().trim().min(1).max(20)).describe("ZIP or postal code"),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/, "Use the 2-letter country code, such as US")
    .describe("ISO 3166-1 alpha-2, such as US"),
});

/** A Google place of the business: the Place ID the review link uses, name and address to show. */
export const googlePlaceSchema = z.object({
  placeId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,255}$/)
    .describe("Google Place ID; the review email links to it"),
  name: z.string().trim().min(1).max(200).describe("The suggestion's name, shown only"),
  address: z.string().trim().min(1).max(300).nullable().describe("Shown only; null when none"),
});

export type GooglePlace = z.infer<typeof googlePlaceSchema>;

/** What the owner sends. The schema above is an answer too, so a place saved before is still read. */
const googlePlaceInput = googlePlaceSchema.extend({
  name: cleanLine(googlePlaceSchema.shape.name),
  address: cleanLine(googlePlaceSchema.shape.address.unwrap())
    .nullable()
    .describe("Shown only; null when none"),
});

// Settle-up day (B195, Edan #286): the weekday the owner squares up with techs. Shown only;
// closing a week stays manual. Spec: agent-os/specs/2026-12-21-0630-settle-up-day

/** Friday: the settle-up day a business starts with (Edan #286). */
export const DEFAULT_SETTLE_UP_WEEKDAY = 5;

/** 0 (Sunday) to 6 (Saturday), as search weekdays (WEEKDAYS). */
export const settleUpWeekdaySchema = z
  .int()
  .min(0)
  .max(WEEKDAYS - 1);

/** The settle-up day and its next date, read in the business time zone. */
export const settleUpDaySchema = z.object({
  weekday: settleUpWeekdaySchema,
  /** Today when today is the weekday, else the next such day; yyyy-mm-dd in the business zone. */
  nextOn: z.iso.date(),
});
export type SettleUpDay = z.infer<typeof settleUpDaySchema>;

/** What customer messages and receipts show about the business (B113). */
export const businessDetailsSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  phone: z.string().nullable().describe("E.164, or null when not set"),
  address: businessAddressSchema.nullable().describe("null when not set"),
  timeZone: z.string().describe("IANA name"),
  googlePlace: googlePlaceSchema
    .nullable()
    .describe("The Google review link's place (B295); null: not set, no review email"),
  settleUp: settleUpDaySchema.describe("The settle-up weekday and its next date (B195)"),
  trade: z
    .enum(tradePackKeys)
    .optional()
    .describe("The trade picked in setup (B537); left out: not known"),
  worksAlone: z
    .boolean()
    .optional()
    .describe("The owner's answer in setup: alone, or with techs (B537); left out: not answered"),
  taxBasisPoints: taxBasisPoints
    .optional()
    .describe(
      "The tax rate a new job, estimate and invoice starts with (B487): 825 is 8.25%; left out: none saved",
    ),
  techSharesTax: z
    .boolean()
    .optional()
    .describe(
      "Who keeps the tax (B718): false, the business keeps it all; true, it is split like the price. Left out by an older API",
    ),
});

export type BusinessDetails = z.infer<typeof businessDetailsSchema>;

/** A later trade reads as not known, so an older app keeps the rest of the answer (B537). */
const businessDetailsReads = z.object({
  business: businessDetailsSchema.extend({
    trade: businessDetailsSchema.shape.trade.catch(undefined),
  }),
});

const businessParams = z.object({ businessId: z.uuid() });

const businessNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business, or it was removed",
} as const;

export const getBusinessDetails = defineRoute({
  id: "getBusinessDetails",
  method: "get",
  path: "/v1/businesses/{businessId}",
  tag: "identity",
  summary:
    "The business's name, phone, address and time zone, as customer messages and receipts show them, and its setup answers",
  access: "business.manage",
  revalidate: "no-store",
  params: businessParams,
  response: {
    status: 200,
    schema: z.object({ business: businessDetailsSchema }),
    reads: businessDetailsReads,
  },
  errors: [businessNotFound],
});

// Spec: agent-os/specs/2026-12-15-1150-business-time-zone (B164).
export const getBusinessTimeZone = defineRoute({
  id: "getBusinessTimeZone",
  method: "get",
  path: "/v1/businesses/{businessId}/time-zone",
  tag: "identity",
  summary:
    "The business time zone, for any active member: the phone shows dates in it, never the phone's zone",
  access: "signed_in",
  params: businessParams,
  response: {
    status: 200,
    schema: z.object({ timeZone: z.string().describe("IANA name, such as America/New_York") }),
  },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not an active member of the business, or it was removed",
    },
  ],
});

// Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B597).
export const getBusinessTaxRate = defineRoute({
  id: "getBusinessTaxRate",
  method: "get",
  path: "/v1/businesses/{businessId}/tax-rate",
  tag: "identity",
  summary:
    "The tax rate a new estimate starts with, for anyone who prices jobs: a tech can't read the business's other details",
  access: "job.close",
  params: businessParams,
  response: {
    status: 200,
    schema: z.object({
      taxBasisPoints: taxBasisPoints
        .nullable()
        .describe("825 is 8.25%; null: the business saved none"),
    }),
  },
  errors: [businessNotFound],
});

export const updateBusinessDetails = defineRoute({
  id: "updateBusinessDetails",
  method: "patch",
  path: "/v1/businesses/{businessId}",
  tag: "identity",
  summary:
    "Change the business's name, phone, address, time zone, Google place, settle-up day, tax rate, who keeps the tax or whether the owner works alone. Only the fields sent change; phone, address or tax rate null clears it, an address is sent whole. Answers the whole business",
  access: "business.manage",
  params: businessParams,
  body: z
    .object({
      name: cleanLine(z.string().trim().min(1).max(80)).optional(),
      phone: phoneSchema.nullable().optional().describe("Typed any way; saved as E.164"),
      address: businessAddressInput.nullable().optional(),
      timeZone: z.string().refine(isTimeZone, "Unknown time zone").optional().describe("IANA name"),
      googlePlace: googlePlaceInput
        .nullable()
        .optional()
        .describe("Saved whole (B295); null clears it (no review email); left out: kept"),
      settleUpWeekday: settleUpWeekdaySchema
        .optional()
        .describe("B195; moves the next settle-up date only, past settle-ups stay"),
      worksAlone: z
        .boolean()
        .optional()
        .describe(
          "B537; what the owner says in setup. The tech share and invites stay as they are",
        ),
      taxBasisPoints: taxBasisPoints
        .nullable()
        .optional()
        .describe(
          "B487; the tax rate a new job, estimate and invoice starts with, 825 is 8.25%. null clears it. Saved ones never change",
        ),
      techSharesTax: z
        .boolean()
        .optional()
        .describe(
          "B718; true splits the tax like the price, false gives it all to the business. Counts for jobs closed after it",
        ),
    })
    .refine((body) => Object.values(body).some((value) => value !== undefined), {
      message: "Send at least one field",
    }),
  response: {
    status: 200,
    schema: z.object({ business: businessDetailsSchema }),
    reads: businessDetailsReads,
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A field is wrong, or the database does not know the time zone name",
    },
    businessNotFound,
    {
      status: 503,
      code: "database_busy",
      when: "The database took too long. Nothing was saved; retry",
    },
  ],
});

// Spec: agent-os/specs/2026-12-20-2025-google-review-link (B295, Edan #428). The review email
// (B127) links straight to Google with the saved Place ID; none saved: no review email.

export const suggestBusinessPlaces = defineRoute({
  id: "suggestBusinessPlaces",
  method: "post",
  path: "/v1/businesses/{businessId}/google-places/suggest",
  tag: "identity",
  summary:
    "Google places (businesses, not street addresses) for the typed text, at most 5, to pick the business's Google review link. POST: the typed text stays out of URLs",
  access: "business.manage",
  params: businessParams,
  body: z.object({
    text: cleanLine(z.string().trim().min(3).max(200)),
    sessionToken: z.uuid().describe("Made on the device for one search"),
  }),
  response: {
    status: 200,
    schema: z.object({ suggestions: z.array(googlePlaceSchema).max(5) }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "The text is shorter than 3 characters, or has a control or broken character inside",
    },
    businessNotFound,
    { status: 429, code: "rate_limited", when: "Too many Places searches by this caller" },
    {
      status: 503,
      code: "maps_unavailable",
      when: "Google Places is down or refused us. Try again later; the rest of the form still saves",
    },
    featureOffError,
    addressSearchOffError,
  ],
});

/** How an owner sends an invite (B477): their own Messages or WhatsApp app, or our email. */
export const INVITE_CHANNELS = ["text", "whatsapp", "email"] as const;
export type InviteChannel = (typeof INVITE_CHANNELS)[number];

const inviteContact = {
  phone: z.string().nullable().describe("E.164; null when invited by email"),
  email: z.string().nullable().describe("Lower case; null when invited by phone"),
  channel: z.enum(INVITE_CHANNELS).nullable().describe("Null when the app did not say"),
};

export const inviteSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  ...inviteContact,
  name: z.string(),
  techPercent: z.int().min(0).max(100),
  expiresAt: z.iso.datetime(),
});

export type Invite = z.infer<typeof inviteSchema>;

/** Longest name on an invite, counted like zod (`.length`). */
export const INVITE_NAME_MAX = 80;

/** Where an invite goes: `email` for the email channel, else `phone`. Never both. */
const inviteContactFields = {
  channel: z
    .enum(INVITE_CHANNELS)
    .optional()
    .describe("email: the API sends it. text, whatsapp or not set: the API sends nothing"),
  phone: phoneSchema.optional().describe("Typed any way; saved as E.164"),
  email: customerEmailSchema.optional().describe("For channel email; saved lower case"),
};
const contactFits = (body: { channel?: string | undefined; phone?: unknown; email?: unknown }) =>
  body.channel === "email"
    ? body.email !== undefined && body.phone === undefined
    : body.phone !== undefined && body.email === undefined;
const contactProblem = {
  path: ["channel"],
  message: "Channel email needs an email; text, whatsapp or none need a phone. Never both",
};

const madeInviteSchema = z.object({
  invite: inviteSchema,
  token: z.string(),
  link: z.string().describe("The https join link to send: the web address, with the token after #"),
  emailSent: z
    .boolean()
    .optional()
    .describe("Only for channel email. False: the invite is there but the email did not go out"),
});

const alreadyMember = {
  status: 409,
  code: "already_member",
  when: "The phone or login email is an active member of this business",
} as const;

const inviteEmailsLimited = {
  status: 429,
  code: "rate_limited",
  when: "Channel email: 20 invite emails a day for the business, 3 to this address, or no email left today for the business or for all businesses (UTC day). Retry-After gives the seconds to wait. Nothing is saved or sent; text and WhatsApp still work",
} as const;

export const createInvite = defineRoute({
  id: "createInvite",
  method: "post",
  path: "/v1/invites",
  tag: "identity",
  summary:
    "Invite a tech into a business by text, WhatsApp or email. With channel email the API sends the link; else the owner sends it from their own phone. The link works once, for 7 days. An open invite for the same phone or email stops working. The token and link come back once, here",
  access: "team.manage",
  body: z
    .object({
      businessId: z.uuid(),
      ...inviteContactFields,
      name: cleanLine(z.string().trim().min(1).max(INVITE_NAME_MAX)),
      techPercent: z.int().min(0).max(100).optional().describe("Default: the business's percent"),
    })
    .refine(contactFits, contactProblem),
  response: { status: 201, schema: madeInviteSchema },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    alreadyMember,
    inviteEmailsLimited,
  ],
});

export const joinInvite = defineRoute({
  id: "joinInvite",
  method: "post",
  path: "/v1/invites/join",
  tag: "identity",
  summary:
    "Join a business with a live invite link: whoever holds the token joins, no phone match (B130 choice 1). Sending it again answers the same business. Refresh the session after it, so the token holds the business",
  access: "signed_in",
  noBusinessCheck: "The caller has no business yet: the invite made for their phone names it",
  body: z.object({
    token: z.string().min(43).max(100).describe("From the invite link"),
    phone: phoneSchema
      .optional()
      .describe(
        "The person's own contact phone, saved when they join. Left out: it stays as it is. The invite's phone is never copied, as the link may go to another phone",
      ),
  }),
  response: { status: 200, schema: z.object({ business: businessSchema }) },
  errors: [
    {
      status: 404,
      code: "invite_not_found",
      when: "No invite has this token, its business is deleted, or the caller has no account",
    },
    {
      status: 409,
      code: "invite_expired",
      when: "The invite is older than 7 days, replaced, canceled or used by another person",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "The person or their address joined too often in 15 minutes",
    },
  ],
});

// Invite preview (B38, spec 2026-12-21-0300-invite-a-tech-phone, B130 shape "Invite by share
// sheet and join"). Before sign in, so the Invitation screen can name the business. No inviter
// name and no percent until issue #539.
export const invitePreviewSchema = z.object({
  businessName: z.string(),
  invitedName: z.string().describe("The name the owner typed on the invite"),
  expiresAt: z.iso.datetime(),
  timeZone: z.string().describe("The business's IANA name, to show the last day in (B695)"),
});

export type InvitePreview = z.infer<typeof invitePreviewSchema>;

/** Null: an older API left the zone out, or this device does not know it (B695). */
const invitePreviewReads = invitePreviewSchema.extend({
  timeZone: invitePreviewSchema.shape.timeZone.refine(isTimeZone).nullable().catch(null),
});

/** The invite as our apps read it. */
export type ReadInvitePreview = z.infer<typeof invitePreviewReads>;

export const previewInvite = defineRoute({
  id: "previewInvite",
  method: "post",
  path: "/auth/invites/preview",
  tag: "identity",
  summary:
    "The business name and time zone and the invited name of a live invite, so the link can be shown before sign in. Never the phone, percent or who sent it. The token goes in the body, so it is never in request logs",
  access: "public",
  noBusinessCheck: "Before sign in: the one-time token is the proof, an IP limit guards it",
  body: z.object({
    token: z.string().min(43).max(100).describe("From the invite link"),
  }),
  response: {
    status: 200,
    schema: z.object({ invite: invitePreviewSchema }),
    reads: z.object({ invite: invitePreviewReads }),
  },
  errors: [
    {
      status: 404,
      code: "invite_not_found",
      when: "No live invite has this token: unknown, used, expired, replaced, canceled, or its business is deleted",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "30 previews from this address in 15 minutes",
    },
  ],
});

export const memberSchema = z.object({
  businessId: z.uuid(),
  userId: z.uuid(),
  active: z.boolean(),
});

export type Member = z.infer<typeof memberSchema>;

export const disableMember = defineRoute({
  id: "disableMember",
  method: "post",
  path: "/v1/members/disable",
  tag: "identity",
  summary:
    "Disable a tech in a business: the business's data is closed to them at once. Their sessions end only when no other active business is left. Their jobs and history stay. Sending it again answers the same",
  access: "team.manage",
  body: z.object({ businessId: z.uuid(), userId: z.uuid() }),
  response: { status: 200, schema: z.object({ member: memberSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller or the person is not in the business",
    },
    {
      status: 409,
      code: "protected_member",
      when: "The person can manage the business (business.manage) or is the caller",
    },
  ],
});

/** Turn a disabled member back on (B111): same role and percent, no new invite. */
export const enableMember = defineRoute({
  id: "enableMember",
  method: "post",
  path: "/v1/members/enable",
  tag: "identity",
  summary:
    "Turn a disabled member of a business back on, with the role and percent they had. No invite is sent. Sending it again answers the same",
  access: "team.manage",
  body: z.object({ businessId: z.uuid(), userId: z.uuid() }),
  response: { status: 200, schema: z.object({ member: memberSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller or the person is not in the business",
    },
    {
      status: 409,
      code: "protected_member",
      when: "The person can manage the business (business.manage)",
    },
  ],
});

/**
 * Leave a business (B116): the caller's own membership ends. No key: it is their own record, so
 * the handler checks the caller is a member and the database checks again live.
 */
export const leaveBusiness = defineRoute({
  id: "leaveBusiness",
  method: "post",
  path: "/v1/members/leave",
  tag: "identity",
  summary:
    "Leave a business: the caller's own membership ends and the business's data is closed to them at once. Their offers still waiting close, their accepted jobs go back to Unassigned, started jobs and their balance stay for the owner to settle. Their sessions end only when no other active business is left. Sending it again answers the same",
  access: "signed_in",
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ member: memberSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not an active member of the business",
    },
    {
      status: 409,
      code: "last_manager",
      when: "The caller can manage the business (business.manage) and no other active member can",
    },
  ],
});

/** An erased member (B232): ids and the newest erase time only, never the person's other businesses. */
export const erasedMemberSchema = z.object({
  businessId: z.uuid(),
  userId: z.uuid(),
  erasedAt: z.iso.datetime().describe("The newest erase; sending it again answers the same time"),
});

export type ErasedMember = z.infer<typeof erasedMemberSchema>;

// Spec: agent-os/specs/2026-12-19-2300-tech-deletion-request (B232, issue #228). POST, not
// DELETE: an erase is final, a DELETE is a soft delete with a restore window.
export const eraseMember = defineRoute({
  id: "eraseMember",
  method: "post",
  path: "/v1/members/erase",
  tag: "identity",
  summary:
    "Erase a person's data in a business on their deletion request: their GPS points and personal fields there are erased and their membership ends. Money, jobs and ledger lines stay and read as a removed person (no name). Sending it again answers the newest erase",
  access: "team.erase",
  body: z.object({ businessId: z.uuid(), userId: z.uuid() }),
  response: { status: 200, schema: z.object({ member: erasedMemberSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or the person was never a member of it",
    },
    {
      status: 409,
      code: "protected_member",
      when: "The person can manage the business (business.manage) or is the caller",
    },
    {
      status: 409,
      code: "member_has_started_job",
      when: "The person holds a job on the way or arrived in the business; take it back first",
    },
  ],
});

/** A whole split percent, 0-100 (F4: 37.5 is refused). */
const splitPercent = z.int().min(0).max(100);

/** A member's split percent (B110). */
export const memberPercentSchema = z.object({
  businessId: z.uuid(),
  userId: z.uuid(),
  techPercent: splitPercent.nullable().describe("null: follows the business default"),
  percentInUse: splitPercent.describe(
    "What the next close uses when the job has no own percent: techPercent, else the business default",
  ),
});

export type MemberPercent = z.infer<typeof memberPercentSchema>;

export const setMemberPercent = defineRoute({
  id: "setMemberPercent",
  method: "post",
  path: "/v1/members/percent",
  tag: "identity",
  summary:
    "Set a member's split percent, or null to follow the business default. It counts for jobs closed after the change only; closed jobs and their ledger lines keep their percent. Sending it again answers the same",
  access: "team.manage",
  body: z.object({
    businessId: z.uuid(),
    userId: z.uuid(),
    techPercent: splitPercent.nullable().describe("null: follow the business default"),
  }),
  response: { status: 200, schema: z.object({ member: memberPercentSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller or the person is not in the business, or the person is disabled or removed",
    },
  ],
});

/** The business's split settings (B110). */
export const businessSplitSchema = z.object({
  businessId: z.uuid(),
  defaultTechPercent: splitPercent,
});

export type BusinessSplit = z.infer<typeof businessSplitSchema>;

export const setBusinessSplit = defineRoute({
  id: "setBusinessSplit",
  method: "put",
  path: "/v1/businesses/{businessId}/split",
  tag: "identity",
  summary:
    "Set the business default percent: for new invites without a percent and techs who follow the default. It counts for jobs closed after the change only. Sending it again answers the same",
  access: "business.manage",
  params: businessParams,
  body: z.object({ defaultTechPercent: splitPercent }),
  response: { status: 200, schema: z.object({ split: businessSplitSchema }) },
  errors: [businessNotFound],
});

// Spec: agent-os/specs/2026-12-18-2010-default-share-read (B254).
export const getBusinessSplit = defineRoute({
  id: "getBusinessSplit",
  method: "get",
  path: "/v1/businesses/{businessId}/split",
  tag: "identity",
  summary:
    "The business default percent: what techs who follow the default get at close. For those who set techs' percents",
  access: "team.manage",
  params: businessParams,
  response: { status: 200, schema: z.object({ split: businessSplitSchema }) },
  errors: [businessNotFound],
});

// Team list (B114, spec 2026-12-15-0635-team-list).

/** One person on the team list: active or disabled, never a removed one. */
export const teamMemberSchema = z.object({
  userId: z.uuid(),
  name: z.string().nullable().describe("null when the person never gave a name"),
  phone: z.string().nullable().describe("Contact phone, E.164; null when they gave none (B132)"),
  roleKey: z.string().describe("owner, technician, ..."),
  roleName: z.string(),
  manages: z.boolean().describe("The role holds business.manage (owner): listed first"),
  takesJobs: z.boolean().describe("The role holds job.accept"),
  active: z.boolean().describe("false: disabled, the business is closed to them"),
  techPercent: splitPercent.nullable().describe("null: follows the business default"),
  percentInUse: splitPercent.describe(
    "What the next close uses when the job has no own percent: techPercent, else the business default",
  ),
  openJobs: z
    .int()
    .min(0)
    .describe("Jobs of this business they hold now: accepted, on the way or arrived"),
  loginEmail: z
    .string()
    .nullable()
    .describe(
      "The email they log in with (B38, B130 choice 1); null when they have no email login",
    ),
  notes: z
    .string()
    .nullable()
    .describe(
      "The team's private notes about them (B624); a tech never reads them, who manages the team does",
    ),
  // Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B802)
  locationOn: z
    .boolean()
    .optional()
    .describe(
      "The owner turned location on for them: their phone may ask to share it at On my way and Arrived. Missing from an older API: off",
    ),
});

export type TeamMember = z.infer<typeof teamMemberSchema>;

const teamNotFound = {
  status: 404,
  code: "not_found",
  when: "The caller is not in the business",
} as const;

export const listMembers = defineRoute({
  id: "listMembers",
  method: "get",
  path: "/v1/members",
  tag: "identity",
  summary:
    "The business's team, unpaged: those who manage it first, then active members, then disabled ones, each by name. Removed people are left out",
  access: "team.manage",
  revalidate: "no-store",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ members: z.array(teamMemberSchema) }) },
  errors: [teamNotFound],
});

// Past members (B305, Edan #517): techs who left on their own, so the owner can erase them too.
// Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase

/** A tech whose newest membership ended by leaving (B116), never one an owner turned off. */
export const pastMemberSchema = z.object({
  userId: z.uuid(),
  name: z
    .string()
    .nullable()
    .describe("null when erased in this business (a removed person) or never gave a name"),
  phone: z
    .string()
    .nullable()
    .describe("Contact phone, E.164; null when erased in this business or none given"),
  leftAt: z.iso.datetime().describe("When they left"),
  jobs: z.int().min(0).describe("Jobs of this business they still hold, any status"),
  erasedAt: z.iso
    .datetime()
    .nullable()
    .describe("Their data here was erased after they left; null: not erased yet"),
  balanceCents: z
    .int()
    .nullable()
    .describe(
      "Open balance with this business in integer cents, as listBalances: the sum of their ledger entries not in a settlement. Below 0 they owe the business, above 0 the business owes them, 0 settled. null when the caller's actions here lack balance.view_all",
    ),
});

export type PastMember = z.infer<typeof pastMemberSchema>;

export const listPastMembers = defineRoute({
  id: "listPastMembers",
  method: "get",
  path: "/v1/past-members",
  tag: "identity",
  summary:
    "Techs who left the business on their own, unpaged, newest left first, so the owner can erase their data on request. Erased ones stay listed with no name or phone. Never those who manage the business, those still on the team, or one erased while turned off",
  access: "team.erase",
  // Plain no-store (every route's default), no ETag: B179 keeps revalidate for cheap reads.
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ pastMembers: z.array(pastMemberSchema) }) },
  errors: [teamNotFound],
});

/** An invite not used, canceled or replaced yet. An expired one stays until resent or canceled. */
export const pendingInviteSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  ...inviteContact,
  techPercent: splitPercent,
  sentAt: z.iso.datetime().describe("When this link was made"),
  expiresAt: z.iso.datetime(),
  expired: z.boolean().describe("The link no longer works; resend makes a new one"),
});

export type PendingInvite = z.infer<typeof pendingInviteSchema>;

export const listInvites = defineRoute({
  id: "listInvites",
  method: "get",
  path: "/v1/invites",
  tag: "identity",
  summary:
    "The business's pending invites, unpaged, newest first: not used, canceled or replaced. Expired ones are listed with expired true. Never the link token",
  access: "team.manage",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: z.object({ invites: z.array(pendingInviteSchema) }) },
  errors: [teamNotFound],
});

const inviteParams = z.object({ inviteId: z.uuid() });

const inviteUsed = {
  status: 409,
  code: "invite_used",
  when: "The tech already joined with this invite",
} as const;

export const resendInvite = defineRoute({
  id: "resendInvite",
  method: "post",
  path: "/v1/invites/{inviteId}/resend",
  tag: "identity",
  summary:
    "Make a new link for a pending invite, expired or not: same name and percent, 7 days from now. It replaces the old invite, whose link stops working. With a channel it goes to the phone or email in the body, and channel email is sent by the API; without one the contact stays and the API sends nothing. The token and link come back once, here",
  access: "team.manage",
  params: inviteParams,
  body: z
    .object({ businessId: z.uuid(), ...inviteContactFields })
    .refine(
      (body) =>
        body.channel === undefined
          ? body.phone === undefined && body.email === undefined
          : contactFits(body),
      contactProblem,
    ),
  response: { status: 201, schema: madeInviteSchema },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or it has no pending invite with this id (canceled, replaced or unknown)",
    },
    inviteUsed,
    alreadyMember,
    inviteEmailsLimited,
  ],
});

export const cancelInvite = defineRoute({
  id: "cancelInvite",
  method: "post",
  path: "/v1/invites/{inviteId}/cancel",
  tag: "identity",
  summary:
    "Cancel a pending invite: its link stops working and it leaves the list. Sending it again, or for a replaced invite, answers the same",
  access: "team.manage",
  params: inviteParams,
  body: z.object({ businessId: z.uuid() }),
  response: { status: 204 },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or it has no invite with this id",
    },
    inviteUsed,
  ],
});

/** A one-time SMS login code: exactly 6 digits. */
export const smsCodeSchema = z.string().regex(/^[0-9]{6}$/, "Enter the 6-digit code");

/**
 * The install's random id on every login route (B262, B281). A hint for the new-device notice,
 * never a secret or a credential: the API keeps only its HMAC.
 */
const deviceIdSchema = z
  .uuid()
  .optional()
  .describe(
    "A random id this install made once and keeps (no hardware id). A login from an id the person has not used before sends them a notice (B262)",
  );

/** A normal Supabase session the API made after its own check (ADR 0015). */
export const loginSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.iso.datetime().describe("When the access token expires, ISO UTC"),
});

export type LoginSession = z.infer<typeof loginSessionSchema>;

const databaseBusy = {
  status: 503,
  code: "database_busy",
  when: "The database took too long. Nothing was saved; retry",
} as const;

export const sendSmsCode = defineRoute({
  id: "sendSmsCode",
  method: "post",
  path: "/auth/sms-codes",
  tag: "identity",
  summary:
    "Send a 6-digit login code to a phone (valid 10 minutes). The same answer whether or not the phone has an account. A new code replaces the phone's earlier ones",
  access: "public",
  noBusinessCheck: "Before login: no caller and no business yet, limits guard it instead",
  body: z.object({ phone: phoneSchema.describe("Typed any way; sent to its E.164 form") }),
  response: {
    status: 202,
    schema: z.object({
      resendAfterSeconds: z.int().positive(),
      expiresInSeconds: z.int().positive(),
    }),
  },
  errors: [
    {
      status: 429,
      code: "resend_too_soon",
      when: "A code went to this phone less than 30 seconds ago",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "5 codes to this phone or 20 from this address in the last hour, or the daily cap for everyone",
    },
    {
      status: 503,
      code: "sms_unavailable",
      when: "The text could not be sent. The code still counts against the limits; ask again after 30 seconds",
    },
    databaseBusy,
  ],
});

export const verifySmsCode = defineRoute({
  id: "verifySmsCode",
  method: "post",
  path: "/auth/sms-codes/verify",
  tag: "identity",
  summary:
    "Log in with the phone's newest code: answers a Supabase session (creates the person on a first login). 5 wrong tries spend the code",
  access: "public",
  noBusinessCheck: "Before login: no caller and no business yet, the code and limits guard it",
  body: z.object({
    phone: phoneSchema,
    code: smsCodeSchema,
    deviceId: deviceIdSchema,
  }),
  response: { status: 200, schema: z.object({ session: loginSessionSchema }) },
  errors: [
    {
      status: 422,
      code: "code_invalid",
      when: "The code is wrong, expired, used, replaced or out of tries, or none was sent. Ask for a new code",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "Too many codes tried from this address in 15 minutes",
    },
    {
      status: 503,
      code: "auth_unavailable",
      when: "Sign-in could not finish. The code is not spent; retry",
    },
    databaseBusy,
  ],
});

// Log in without SMS (B132, spec 2026-12-15-0510-login-without-sms, ADR 0020): sign up and
// forgot password prove the email with a one-time code sent by email.

/** A login email as typed: trimmed and lower case, nothing else folded (no dots, no "+"). */
export const loginEmailSchema = customerEmailSchema.describe("Trimmed and saved lower case");

/** A one-time emailed code: exactly 6 digits, like the SMS code. */
export const emailCodeSchema = smsCodeSchema;

/**
 * A new password as sent. Length (10 to 128) and the leaked check are the API's rules and answer
 * 422 `password_rejected` before any code try is spent; this cap only refuses an absurd body.
 */
export const newPasswordSchema = z.string().min(1).max(1024);

const codeSentSchema = z.object({
  resendAfterSeconds: z.int().positive(),
  expiresInSeconds: z.int().positive(),
});

const resendTooSoon = {
  status: 429,
  code: "resend_too_soon",
  when: "A code of this kind was asked for this address or name less than 30 seconds ago, known or not",
} as const;

const emailUnavailable = {
  status: 503,
  code: "email_unavailable",
  when: "The email could not be sent. The code still counts against the limits; ask again after 30 seconds",
} as const;

const passwordRejected = {
  status: 422,
  code: "password_rejected",
  when: "The new password is under 10 or over 128 characters, or on the leaked list. No code try is spent",
} as const;

const emailCodeInvalid = {
  status: 422,
  code: "code_invalid",
  when: "The code is wrong, expired, used, replaced, out of tries, for another purpose or address, or none was sent. Ask for a new code",
} as const;

const verifyRateLimited = {
  status: 429,
  code: "rate_limited",
  when: "Too many codes tried from this address in 15 minutes",
} as const;

export const sendSignUpCode = defineRoute({
  id: "sendSignUpCode",
  method: "post",
  path: "/auth/sign-up/codes",
  tag: "identity",
  summary:
    "Email a 6-digit sign up code (valid 10 minutes). An address that already logs in gets a 'you already have an account' email instead. The same answer either way. A new code replaces the address's earlier ones. With a password, its rules come first, so a refused one sends no code",
  access: "public",
  noBusinessCheck: "Before sign up: no caller and no business yet, limits guard it instead",
  body: z.object({
    email: loginEmailSchema,
    password: newPasswordSchema
      .optional()
      .describe(
        "The password the account will get, only checked here, never kept. Older apps leave it out",
      ),
  }),
  response: { status: 202, schema: codeSentSchema },
  errors: [
    {
      status: 422,
      code: "password_rejected",
      when: "The password is under 10 or over 128 characters, or on the leaked list. No code is sent",
    },
    resendTooSoon,
    {
      status: 429,
      code: "rate_limited",
      when: "5 sign up codes to this address or 20 from this IP in the last hour, or the daily cap for everyone; or 20 leaked-password checks from this IP in 15 minutes",
    },
    emailUnavailable,
    {
      status: 503,
      code: "auth_unavailable",
      when: "The leaked-password check could not be reached. No code is sent; retry",
    },
    databaseBusy,
  ],
});

export const signUp = defineRoute({
  id: "signUp",
  method: "post",
  path: "/auth/sign-up",
  tag: "identity",
  summary:
    "Make an account with the email's sign up code, a password and a name, and answer a Supabase session. Password rules come before the code, so a refused password spends no try",
  access: "public",
  noBusinessCheck: "Before sign up: no caller and no business yet, the code and limits guard it",
  body: z.object({
    email: loginEmailSchema,
    code: emailCodeSchema,
    password: newPasswordSchema,
    name: cleanLine(z.string().trim().min(1).max(80)),
    phone: phoneSchema
      .optional()
      .describe("Contact only, never a login. Typed any way; saved as E.164"),
  }),
  response: { status: 201, schema: z.object({ session: loginSessionSchema }) },
  errors: [
    passwordRejected,
    emailCodeInvalid,
    verifyRateLimited,
    {
      status: 503,
      code: "auth_unavailable",
      when: "Sign up could not finish, or the leaked-password check could not be reached. The code is not spent; retry",
    },
    databaseBusy,
  ],
});

/**
 * A login name as typed: email or username, has "@" means email. The API lower cases it. The limits
 * and answers never say if it is known.
 */
const loginNameSchema = cleanLine(z.string().trim().min(1).max(254));

export const requestPasswordReset = defineRoute({
  id: "requestPasswordReset",
  method: "post",
  path: "/auth/password-resets",
  tag: "identity",
  summary:
    "Email a 6-digit reset code to the account's login email for an email or username. The same answer for a known and an unknown name, also when the email could not be sent, and never the email",
  access: "public",
  noBusinessCheck: "Before login: no caller and no business yet, limits guard it instead",
  body: z.object({
    name: loginNameSchema.describe("Email or username; has '@' means email"),
  }),
  response: { status: 202, schema: codeSentSchema },
  errors: [
    resendTooSoon,
    {
      status: 429,
      code: "rate_limited",
      when: "5 reset codes for this name or 20 from this IP in the last hour, or the daily cap for everyone",
    },
    databaseBusy,
  ],
});

export const confirmPasswordReset = defineRoute({
  id: "confirmPasswordReset",
  method: "post",
  path: "/auth/password-resets/confirm",
  tag: "identity",
  summary:
    "Set a new password with the reset code and answer a Supabase session. Password rules come before the code, so a refused password spends no try",
  access: "public",
  noBusinessCheck: "Before login: no caller and no business yet, the code and limits guard it",
  body: z.object({
    name: loginNameSchema.describe("The same email or username the code was asked for"),
    code: emailCodeSchema,
    password: newPasswordSchema,
    deviceId: deviceIdSchema,
  }),
  response: { status: 200, schema: z.object({ session: loginSessionSchema }) },
  errors: [
    passwordRejected,
    emailCodeInvalid,
    verifyRateLimited,
    {
      status: 503,
      code: "auth_unavailable",
      when: "The leaked-password check could not be reached. Nothing is saved and the code is not spent; retry",
    },
    {
      status: 503,
      code: "password_saved",
      when: "The new password is saved, but the session could not be made. Log in with the new password",
    },
    databaseBusy,
  ],
});

// Password login and Me > Login & security (B37, specs 2026-12-13-0840-login and
// 2026-12-15-0510-login-without-sms, choices 4 and 5). Wrong, unknown and locked all answer one
// 422 `login_failed`: 401 would make the app client sign the caller out (`onUnauthorized`).

/**
 * A username: 3 to 30 of letters, digits, "." and "_", saved lower case. At least one letter, so
 * a phone number typed as a login name never matches one (choice 6).
 */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .string()
      .regex(
        /^(?=[a-z0-9._]*[a-z])[a-z0-9._]{3,30}$/,
        "Use 3 to 30 letters, digits, '.' or '_', with at least one letter",
      ),
  );

/** A password as sent to log in or prove the current one. Over 128 is refused before hashing. */
const currentPasswordSchema = z.string().min(1).max(1024);

const loginFailed = {
  status: 422,
  code: "login_failed",
  when: "Wrong name or password, an unknown name, or a locked name: always the same answer, offering Forgot password",
} as const;

const currentPasswordWrong = {
  status: 422,
  code: "login_failed",
  when: "The current password is wrong (it counts toward the lockout of the person's names). Nothing changed",
} as const;

export const logInWithPassword = defineRoute({
  id: "logInWithPassword",
  method: "post",
  path: "/auth/password-logins",
  tag: "identity",
  summary:
    "Log in with an email or username and the password: answers a Supabase session. 5 wrong tries for one typed name in 15 minutes lock it for 15 minutes, with the same answer as a wrong password",
  access: "public",
  noBusinessCheck: "Before login: no caller and no business yet, the password and limits guard it",
  body: z.object({
    name: loginNameSchema.describe("Email or username; has '@' means email. A phone never logs in"),
    password: currentPasswordSchema,
    deviceId: deviceIdSchema,
  }),
  response: { status: 200, schema: z.object({ session: loginSessionSchema }) },
  errors: [
    loginFailed,
    {
      status: 429,
      code: "rate_limited",
      when: "30 wrong logins from this IP in 15 minutes",
    },
    {
      status: 503,
      code: "auth_unavailable",
      when: "The password was right but sign-in could not finish. Retry",
    },
    databaseBusy,
  ],
});

/** What Me > Login & security shows. Never a pending email. */
export const myLoginSchema = z.object({
  email: z.string(),
  username: z.string().nullable(),
});

export type MyLogin = z.infer<typeof myLoginSchema>;

/** The login read adds who it is (B483); the Me changes keep answering `myLoginSchema`. */
export const myLoginWithNameSchema = myLoginSchema.extend({
  name: z
    .string()
    .nullable()
    .optional()
    .describe("The person's own name; null when they never gave one. Missing from an older API"),
  phone: z
    .string()
    .nullable()
    .optional()
    .describe("Their contact phone, E.164; null when they gave none. Missing from an older API"),
});

export type MyLoginWithName = z.infer<typeof myLoginWithNameSchema>;

export const getMyLogin = defineRoute({
  id: "getMyLogin",
  method: "get",
  path: "/v1/me/login",
  tag: "identity",
  summary:
    "The caller's login email, username, own name and contact phone (Me > Login & security, web sidebar, Join a business)",
  access: "signed_in",
  noBusinessCheck: "The caller's own login, not tied to a business",
  response: { status: 200, schema: myLoginWithNameSchema },
  errors: [
    {
      status: 404,
      code: "login_not_found",
      when: "The caller has no login email (an account from before email login)",
    },
    databaseBusy,
  ],
});

// Business picker on New job (B80, spec 2026-12-19-1430-new-job-business-picker, ADR 0010).

/** One business the caller is a live member of, as the New job business picker shows it. */
export const myBusinessSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  owner: z.boolean().describe("True when the caller's role here is owner (You own it)"),
  features: z.array(paidFeatureSchema).describe("The paid features that are on in this business"),
  locationOn: z
    .boolean()
    .optional()
    .describe(
      "The owner turned location on for the caller here (B802); they still choose if it is shared. Missing from an older API: off",
    ),
});

export type MyBusiness = z.infer<typeof myBusinessSchema>;

/** A missing list reads as none and a later key is dropped, so either side may be older (B677). */
const myBusinessReads = myBusinessSchema.extend({
  features: z
    .array(paidFeatureSchema.nullable().catch(null))
    .transform((keys) => keys.filter((key) => key !== null))
    .catch([]),
});

export const listMyBusinesses = defineRoute({
  id: "listMyBusinesses",
  method: "get",
  path: "/v1/me/businesses",
  tag: "identity",
  summary:
    "The businesses the caller is a live member of (active membership, live business and role), by name then id, with whether the caller owns each. Empty when none",
  access: "signed_in",
  noBusinessCheck:
    "The caller's own memberships; the database keeps only businesses in platform.my_business_ids(), read live",
  response: {
    status: 200,
    schema: z.object({ businesses: z.array(myBusinessSchema) }),
    reads: z.object({ businesses: z.array(myBusinessReads) }),
  },
  errors: [databaseBusy],
});

// Delete my account (B323, Apple 5.1.1(v)): the caller deletes their own login and personal data.
// Spec: agent-os/specs/2026-12-22-0130-delete-my-account

/** An open balance that blocks the delete until it is settled. */
export const accountDeletionBalanceSchema = z.object({
  techId: z.uuid(),
  techName: z.string().nullable().describe("null for a removed person or one with no name"),
  balanceCents: z
    .int()
    .describe(
      "Open balance in integer cents, as listBalances: below 0 the tech owes the business, above 0 the business owes the tech. Never 0",
    ),
});

/** One business the delete touches (a live membership, or a business left with a started job), and what it does there. */
export const accountDeletionBusinessSchema = z.object({
  businessId: z.uuid(),
  name: z.string(),
  closes: z
    .boolean()
    .describe(
      "The caller is the sole active owner (no other active member holds business.manage): the business closes with the account and every member loses access",
    ),
  balances: z
    .array(accountDeletionBalanceSchema)
    .describe(
      "Open balances that block: every tech's when the business closes, else only the caller's own",
    ),
  startedJobs: z
    .int()
    .min(0)
    .describe(
      "Jobs here on the way or arrived that block: every tech's when the business closes, else only the caller's own",
    ),
});

export type AccountDeletionBusiness = z.infer<typeof accountDeletionBusinessSchema>;

export const accountDeletionSchema = z.object({
  canDelete: z.boolean().describe("No business has an open balance or a started job"),
  businesses: z.array(accountDeletionBusinessSchema),
});

export type AccountDeletion = z.infer<typeof accountDeletionSchema>;

export const getAccountDeletion = defineRoute({
  id: "getAccountDeletion",
  method: "get",
  path: "/v1/me/account-deletion",
  tag: "identity",
  summary:
    "What deleting the caller's account does: each live business by name then id, whether it closes with the account, the open balances and started jobs that block the delete. A business the caller left is listed only when a job of theirs there is still on the way or arrived (it blocks); its balances are not shown",
  access: "signed_in",
  noBusinessCheck:
    "The caller's own account across their businesses; the database reads only the caller's memberships and own jobs",
  response: { status: 200, schema: accountDeletionSchema },
  errors: [databaseBusy],
});

// B391 (Edan, #623): a stolen session alone can't delete the account. The address is never an input.
// Spec: agent-os/specs/2026-12-22-1804-delete-account-code
export const requestAccountDeletionCode = defineRoute({
  id: "requestAccountDeletionCode",
  method: "post",
  path: "/v1/me/delete/codes",
  tag: "identity",
  summary:
    "Email a 6-digit code (valid 10 minutes) to the caller's login email, needed by deleteMyAccount. A new code replaces the earlier one. Open balances and started jobs are checked by the delete, not here",
  access: "signed_in",
  noBusinessCheck: "The caller's own login, not tied to a business",
  response: { status: 202, schema: codeSentSchema },
  errors: [
    {
      status: 409,
      code: "no_login_email",
      when: "The account has no login email to send a code to. Nothing was sent",
    },
    resendTooSoon,
    {
      status: 429,
      code: "rate_limited",
      when: "5 account deletion codes to this address or 20 from this IP in the last hour, or the daily cap for everyone",
    },
    emailUnavailable,
    databaseBusy,
  ],
});

// POST, not DELETE: the delete is final, a DELETE is a soft delete with a restore window.
export const deleteMyAccount = defineRoute({
  id: "deleteMyAccount",
  method: "post",
  path: "/v1/me/delete",
  tag: "identity",
  summary:
    "Delete the caller's account: login email, password, name, phone and username go, every session ends, and their data in every business they were ever in is erased as eraseMember does. Money, jobs and audit rows stay and read as a removed person (no name). A business the caller is the sole owner of closes (soft deleted) and its members lose access. Needs the newest code of requestAccountDeletionCode; a refusal for a balance or a job does not spend it. Sending it again with a still valid token answers the first delete",
  access: "signed_in",
  noBusinessCheck: "The caller's own account, not tied to one business",
  body: z.object({ code: emailCodeSchema }),
  response: {
    status: 200,
    schema: z.object({
      deletedAt: z.iso.datetime(),
      closedBusinessIds: z
        .array(z.uuid())
        .describe("Businesses that closed with the account; empty on a repeat"),
    }),
  },
  errors: [
    {
      status: 409,
      code: "open_balance",
      when: "A live business of the caller has an open balance that blocks (see getAccountDeletion). Nothing changed",
    },
    {
      status: 409,
      code: "started_job",
      when: "The caller has a job on the way or arrived, or a business that would close has one (see getAccountDeletion). Nothing changed",
    },
    {
      status: 409,
      code: "no_login_email",
      when: "The account has no login email, so no code can prove the delete. Nothing changed",
    },
    {
      ...emailCodeInvalid,
      when: "The code is wrong, expired, used, replaced, out of tries, for another purpose or person, sent to an earlier login email, or none was sent. Checked before balances and jobs. Ask for a new code",
    },
    verifyRateLimited,
    databaseBusy,
  ],
});

export const changePassword = defineRoute({
  id: "changePassword",
  method: "post",
  path: "/v1/me/password",
  tag: "identity",
  summary:
    "Change the password with the current one. Ends every other session and refresh token of the caller and writes an audit row with no values",
  access: "signed_in",
  noBusinessCheck: "The caller's own login, not tied to a business",
  body: z.object({ currentPassword: currentPasswordSchema, newPassword: newPasswordSchema }),
  response: { status: 204 },
  errors: [
    currentPasswordWrong,
    { ...passwordRejected, when: "The new password is under 10 or over 128 characters, or leaked" },
    { status: 429, code: "rate_limited", when: "Too many tries from this IP" },
    {
      status: 503,
      code: "auth_unavailable",
      when: "The leaked-password check could not be reached. Nothing changed; retry",
    },
    databaseBusy,
  ],
});

export const requestEmailChange = defineRoute({
  id: "requestEmailChange",
  method: "post",
  path: "/v1/me/email",
  tag: "identity",
  summary:
    "Start a login email change with the current password: emails a 6-digit code to the new address (valid 10 minutes). An address another person uses, or an email that could not be sent, gets the same answer after the same time and no code. The login email stays until the code is confirmed",
  access: "signed_in",
  noBusinessCheck: "The caller's own login, not tied to a business",
  body: z.object({ newEmail: loginEmailSchema, currentPassword: currentPasswordSchema }),
  response: { status: 202, schema: codeSentSchema },
  errors: [
    currentPasswordWrong,
    resendTooSoon,
    {
      status: 429,
      code: "rate_limited",
      when: "5 email changes asked for by this person in 24 hours (Retry-After gives the seconds to wait), 5 email change codes to this address or 20 codes from this IP in the last hour, or the daily cap for everyone",
    },
    databaseBusy,
  ],
});

export const confirmEmailChange = defineRoute({
  id: "confirmEmailChange",
  method: "post",
  path: "/v1/me/email/confirm",
  tag: "identity",
  summary:
    "Finish a login email change with the code sent to the new address. The old address gets a notice email; every other session and refresh token of the caller ends; audit row with no values",
  access: "signed_in",
  noBusinessCheck: "The caller's own login, not tied to a business",
  body: z.object({ newEmail: loginEmailSchema, code: emailCodeSchema }),
  response: { status: 200, schema: myLoginSchema },
  errors: [
    {
      ...emailCodeInvalid,
      when: "The code is wrong, expired, used, replaced, out of tries, for another purpose, address or person, or the address now belongs to another person. Ask for a new code",
    },
    verifyRateLimited,
    databaseBusy,
  ],
});

export const setUsername = defineRoute({
  id: "setUsername",
  method: "put",
  path: "/v1/me/username",
  tag: "identity",
  summary:
    "Add or change the username with the current password. A name once used by anyone, removed people too, is never given again. Ends every other session and refresh token of the caller; audit row with no values",
  access: "signed_in",
  noBusinessCheck: "The caller's own login, not tied to a business",
  body: z.object({ username: usernameSchema, currentPassword: currentPasswordSchema }),
  response: { status: 200, schema: myLoginSchema },
  errors: [
    currentPasswordWrong,
    {
      status: 409,
      code: "username_taken",
      when: "Someone has or had this username. Pick another",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "20 username tries by this person in a minute",
    },
    databaseBusy,
  ],
});

// Remembered web session (B118, spec 2026-12-15-0135-web-stay-logged-in). The refresh token
// lives only in an HttpOnly `__Host-` cookie the API sets; the web reaches these routes on its
// own origin. Once a call has rotated the token it sets the new cookie or ends the session.

/** Header every web session call sends; a cross-site form or script without CORS can't. */
export const WEB_SESSION_HEADER = "x-jovi-web";

/** What the web keeps in memory. Never the refresh token: that stays in the HttpOnly cookie. */
export const webAccessSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.iso.datetime().describe("When the access token expires, ISO UTC"),
});

export type WebAccess = z.infer<typeof webAccessSchema>;

const webHeaderMissing = {
  status: 403,
  code: "web_header_missing",
  when: "The x-jovi-web header is missing (cross-site call)",
} as const;
const webSessionLimited = {
  status: 429,
  code: "rate_limited",
  when: "Too many web session calls from this address",
} as const;
const authUnavailable = {
  status: 503,
  code: "auth_unavailable",
  when: "Supabase Auth could not be reached. Nothing changed; retry",
} as const;

export const startWebSession = defineRoute({
  id: "startWebSession",
  method: "post",
  path: "/auth/web-session",
  tag: "identity",
  summary:
    "Stay logged in for 30 days: send the access token of a log in made in this tab as `Authorization: Bearer` and its refresh token in the body. The API caps that session at 30 days from log in first, then rotates the refresh token and sets the new one in that session's own HttpOnly, Secure, SameSite=Strict `__Host-` cookie (the name holds the session id). Then ends every older remembered session in the request and clears its cookie; a newer one stays. Answers only the access token. On any error the sent refresh token is still unused unless the answer says otherwise",
  access: "public",
  noBusinessCheck:
    "Log in step: the bearer access token and its refresh token prove the person, no business involved",
  body: z.object({ refreshToken: z.string().min(1).max(512) }),
  response: { status: 200, schema: webAccessSchema },
  errors: [
    {
      status: 422,
      code: "session_invalid",
      when: "The bearer is missing or bad, the refresh token is unknown, used or ended, or the two belong to different sessions (that rotated session is ended). No cookie",
    },
    webHeaderMissing,
    webSessionLimited,
    authUnavailable,
    databaseBusy,
  ],
});

export const refreshWebSession = defineRoute({
  id: "refreshWebSession",
  method: "post",
  path: "/auth/web-session/refresh",
  tag: "identity",
  summary:
    "A new access token from the newest remembered session cookie (by log in time). Rotates its refresh token on every call and sets the new one in its cookie; never moves the 30-day end. Older sessions in the request are ended and their cookies cleared. If the newest is ended every cookie is cleared: an older one never signs anyone in",
  access: "public",
  noBusinessCheck: "The HttpOnly cookie proves the person, no business involved",
  response: { status: 200, schema: webAccessSchema },
  errors: [
    {
      status: 422,
      code: "session_invalid",
      when: "No remembered session: no cookie, or the token was used twice, logged out, ended by a disable, never remembered or past 30 days from log in. The session is ended and the cookie cleared",
    },
    webHeaderMissing,
    webSessionLimited,
    authUnavailable,
    {
      ...databaseBusy,
      when: "The database is busy after the token was rotated. The new token is set in the cookie; retry",
    },
  ],
});

export const endWebSession = defineRoute({
  id: "endWebSession",
  method: "post",
  path: "/auth/web-session/log-out",
  tag: "identity",
  summary:
    "Log out this person's remembered web session: for each cookie of `userId`, and each one older than their newest, rotates the token once, ends that session through Supabase Auth log out (scope local; its refresh tokens stop working) and clears its cookie. Other people's newer cookies stay. `userId` only picks among the caller's own cookies. No cookie of theirs, or a session already ended: 204 too",
  access: "public",
  noBusinessCheck: "The HttpOnly cookie proves the person, no business involved",
  body: z.object({ userId: z.string().min(1).max(64) }),
  response: { status: 204 },
  errors: [
    webHeaderMissing,
    webSessionLimited,
    {
      status: 503,
      code: "auth_unavailable",
      when: "Supabase Auth could not be reached, so the session could not be ended. The cookie holds a working token (the new one if it was rotated); retry",
    },
  ],
});

export const identityRoutes = [
  createBusiness,
  getBusinessDetails,
  getBusinessTimeZone,
  getBusinessTaxRate,
  updateBusinessDetails,
  suggestBusinessPlaces,
  createInvite,
  joinInvite,
  previewInvite,
  disableMember,
  enableMember,
  leaveBusiness,
  eraseMember,
  listMembers,
  listPastMembers,
  listInvites,
  resendInvite,
  cancelInvite,
  setMemberPercent,
  setBusinessSplit,
  getBusinessSplit,
  sendSmsCode,
  verifySmsCode,
  sendSignUpCode,
  signUp,
  requestPasswordReset,
  confirmPasswordReset,
  logInWithPassword,
  getMyLogin,
  listMyBusinesses,
  changePassword,
  getAccountDeletion,
  requestAccountDeletionCode,
  deleteMyAccount,
  requestEmailChange,
  confirmEmailChange,
  setUsername,
  startWebSession,
  refreshWebSession,
  endWebSession,
] as const;
