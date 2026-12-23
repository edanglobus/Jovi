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

/** Ends every filled pack, so a call that fits nothing else still gets a job. */
export const otherJobType = simpleJobType("other", "Other", "wrench", 60);
