// Jobs routes and shapes. Job types belong to the jobs module (architecture.md).
import { z } from "zod";
import { fieldDefinitionSchema } from "../trade-packs";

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
