// Identity routes: businesses, people, roles. Spec: agent-os/specs/2026-12-13-1900-owner-onboarding
import { z } from "zod";
import { fieldDefinitionSchema, tradePackKeys } from "../trade-packs";
import { defineRoute } from "./route";

/** Split a new business starts with (product-spec F18). */
export const DEFAULT_TECH_PERCENT = 35;

/** True for an IANA time zone name the runtime knows ("America/New_York"). */
export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return name.length > 0;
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

export type Business = z.infer<typeof businessSchema>;
export type JobType = z.infer<typeof jobTypeSchema>;

export const createBusiness = defineRoute({
  id: "createBusiness",
  method: "post",
  path: "/v1/businesses",
  tag: "identity",
  summary:
    "Create a business: the caller becomes its owner and the trade pack's job types are loaded. Sending the same id again answers the saved business. Refresh the session after it, so the token holds the business",
  access: "signed_in",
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
    { status: 409, code: "business_id_taken", when: "Another person's business has this id" },
    { status: 409, code: "phone_not_verified", when: "The caller has no verified login phone" },
  ],
});

export const identityRoutes = [createBusiness] as const;
