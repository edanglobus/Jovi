// A trade pack is data: job types with duration, price range and custom fields (product-spec 8.5).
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
