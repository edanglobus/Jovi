// A trade pack is data: job types with duration, price range and custom fields (product-spec 8.5).
// The lists of keys and icons are here, not in index.ts: the web loads them first, the packs later.
import { z } from "zod";
import { centsSchema } from "../money";

const key = z.string().regex(/^[a-z][a-z0-9_]*$/);

/** One custom field a job type asks for. Its value lives in the job's `custom_fields`. */
export const fieldDefinitionSchema = z
  .object({
    key,
    label: z.string().min(1).max(60),
    type: z.enum(["text", "number", "boolean", "select"]),
    required: z.boolean(),
    options: z.array(z.string().min(1)).min(1).optional(),
  })
  .refine((field) => (field.type === "select") === (field.options !== undefined), {
    message: "A select field has options; other fields have none",
    path: ["options"],
  });

export const jobTypeTemplateSchema = z
  .object({
    key,
    name: z.string().min(1).max(60),
    /** Icon name the app maps to a picture. */
    icon: z.string().min(1),
    durationMinutes: z.int().min(5).max(1440),
    priceMinCents: centsSchema.nullable(),
    priceMaxCents: centsSchema.nullable(),
    fields: z.array(fieldDefinitionSchema),
  })
  .refine(
    (type) =>
      type.priceMinCents === null ||
      type.priceMaxCents === null ||
      type.priceMinCents <= type.priceMaxCents,
    { message: "Min price is above max price", path: ["priceMinCents"] },
  )
  .refine((type) => new Set(type.fields.map((field) => field.key)).size === type.fields.length, {
    message: "Field keys must be unique",
    path: ["fields"],
  });

export const tradePackSchema = z
  .object({
    key,
    name: z.string().min(1),
    /** Icon name of the trade's tile in setup. */
    icon: z.string().min(1),
    /** Empty for "Something else": the owner adds their own. */
    jobTypes: z.array(jobTypeTemplateSchema),
  })
  .refine((pack) => new Set(pack.jobTypes.map((type) => type.key)).size === pack.jobTypes.length, {
    message: "Job type keys must be unique",
    path: ["jobTypes"],
  });

export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;
export type JobTypeTemplate = z.infer<typeof jobTypeTemplateSchema>;
export type TradePack = z.infer<typeof tradePackSchema>;

/** In the order setup shows them. */
export const tradePackKeys = [
  "locksmith",
  "plumbing",
  "electrical",
  "heating_and_air",
  "garage_doors",
  "appliance_repair",
  "other",
] as const;
export type TradePackKey = (typeof tradePackKeys)[number];

// Spec: agent-os/specs/2026-12-15-2100-edit-job-types
/** Icons an owner may pick for a job type they add: every icon the app can draw for a pack. */
export const jobTypeIcons = [
  "home",
  "car",
  "building",
  "key",
  "lock",
  "car-key",
  "safe",
  "wrench",
  "droplets",
  "faucet",
  "toilet",
  "flame",
  "zap",
  "plug",
  "lightbulb",
  "fan",
  "air-vent",
  "snowflake",
  "thermometer",
  "garage",
  "washer",
  "fridge",
  "stove",
  "microwave",
] as const;
export type JobTypeIcon = (typeof jobTypeIcons)[number];
