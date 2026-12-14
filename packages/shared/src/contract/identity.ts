// Identity routes: businesses, people, roles, invites.
// Specs: agent-os/specs/2026-12-13-1900-owner-onboarding, 2026-12-13-2005-tech-invites,
// 2026-12-13-2205-disable-tech
import { z } from "zod";
import { DEFAULT_TECH_PERCENT } from "../constants/limits";
import { phoneSchema } from "../phone";
import { tradePackKeys } from "../trade-packs";
import { jobTypeSchema } from "./jobs";
import { defineRoute } from "./route";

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
    name: z.string().trim().min(1).max(80),
    timeZone: z.string().refine(isTimeZone, "Unknown time zone").describe("IANA name"),
    tradePack: z.enum(tradePackKeys),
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

export const inviteSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  phone: z.string().describe("E.164"),
  name: z.string(),
  techPercent: z.int().min(0).max(100),
  expiresAt: z.iso.datetime(),
});

export type Invite = z.infer<typeof inviteSchema>;

export const createInvite = defineRoute({
  id: "createInvite",
  method: "post",
  path: "/v1/invites",
  tag: "identity",
  summary:
    "Invite a tech by phone into a business. The link works for 7 days and only for that phone. An open invite for the same phone stops working. The token comes back once, here",
  access: "team.manage",
  body: z.object({
    businessId: z.uuid(),
    phone: phoneSchema.describe("Typed any way; saved as E.164"),
    name: z.string().trim().min(1).max(80),
    techPercent: z.int().min(0).max(100).optional().describe("Default: the business's percent"),
  }),
  response: {
    status: 201,
    schema: z.object({ invite: inviteSchema, token: z.string() }),
  },
  errors: [
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    { status: 409, code: "already_member", when: "The phone is already an active member" },
  ],
});

export const joinInvite = defineRoute({
  id: "joinInvite",
  method: "post",
  path: "/v1/invites/join",
  tag: "identity",
  summary:
    "Join a business with an invite made for the caller's verified phone. Sending it again answers the same business. Refresh the session after it, so the token holds the business",
  access: "signed_in",
  noBusinessCheck: "The caller has no business yet: the invite made for their phone names it",
  body: z.object({
    token: z.string().min(43).max(100).describe("From the invite link"),
  }),
  response: { status: 200, schema: z.object({ business: businessSchema }) },
  errors: [
    {
      status: 404,
      code: "invite_not_found",
      when: "No invite has this token, or it is for another phone",
    },
    {
      status: 409,
      code: "invite_expired",
      when: "The invite is older than 7 days or replaced",
    },
    {
      status: 429,
      code: "rate_limited",
      when: "The person or their address joined too often in 15 minutes",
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
    "Disable a tech in a business: all their sessions end at once and the business's data is closed to them. Their jobs and history stay. Sending it again answers the same",
  access: "team.manage",
  body: z.object({ businessId: z.uuid(), userId: z.uuid() }),
  response: { status: 200, schema: z.object({ member: memberSchema }) },
  errors: [
    {
      status: 404,
      code: "not_found",
      when: "The caller or the person is not in the business",
    },
    { status: 409, code: "not_a_technician", when: "The person is not a technician there" },
  ],
});

export const identityRoutes = [createBusiness, createInvite, joinInvite, disableMember] as const;
