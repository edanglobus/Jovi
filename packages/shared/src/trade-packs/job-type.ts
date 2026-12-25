// Helpers for packs whose job types have no price and no custom fields.
import type { JobTypeTemplate } from "./pack-schema";

export const simpleJobType = (
  key: string,
  name: string,
  icon: string,
  durationMinutes: number,
): JobTypeTemplate => ({
  key,
  name,
  icon,
  durationMinutes,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
});

/** Ends every filled pack, so a call that fits nothing else still gets a job. It asks what the job is (B622). */
export const otherJobType: JobTypeTemplate = {
  ...simpleJobType("other", "Other", "wrench", 60),
  fields: [{ key: "what", label: "What is the job?", type: "text", required: true }],
};
