// What the contract needs of the trade packs: a custom field, the trades and the icons. The web has this
// in its first load, so the packs and their own schema are in other files (B322).
import { z } from "zod";

export const keySchema = z.string().regex(/^[a-z][a-z0-9_]*$/);

/** How a custom field is answered. */
export const fieldTypes = ["text", "number", "boolean", "select"] as const;

/** One custom field a job type asks for. Its value lives in the job's `custom_fields`. */
export const fieldDefinitionSchema = z
  .object({
    key: keySchema,
    label: z.string().min(1).max(60),
    type: z.enum(fieldTypes),
    required: z.boolean(),
    options: z.array(z.string().min(1)).min(1).optional(),
  })
  .refine((field) => (field.type === "select") === (field.options !== undefined), {
    message: "A select field has options; other fields have none",
    path: ["options"],
  });

export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;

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
