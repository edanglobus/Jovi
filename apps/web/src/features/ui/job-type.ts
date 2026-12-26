// The words of a job type's checks and save, for setup and Settings, Job types (B475, B322). The rules are
// shared: `job-type-rules.ts` and `job-type-save.ts` of `@jovi/shared` answer codes.
import {
  type Cents,
  formatMoney,
  type JobType,
  type JobTypeFailure,
  type JobTypeLineCode,
  MAX_QUOTED_PRICE_CENTS,
  priceText,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";
import { priceRangeText } from "./money-text";

const LINE_WORDS = {
  nameMissing: "jobType.nameMissing",
  nameTooLong: "jobType.nameTooLong",
  nameTaken: "jobType.nameTaken",
  priceInvalid: "jobType.priceInvalid",
  priceTooHigh: "jobType.priceTooHigh",
  minAboveMax: "jobType.minAboveMax",
  questionMissing: "jobType.questionMissing",
  questionTooLong: "jobType.questionTooLong",
  questionTwice: "jobType.questionTwice",
  percentWrong: "settings.jobTypes.percentWrong",
} as const satisfies Record<JobTypeLineCode, TextKey>;

/** The words under a field (the price limit filled in). */
export const lineText = (line: JobTypeLineCode): string =>
  t(LINE_WORDS[line], { max: formatMoney(MAX_QUOTED_PRICE_CENTS as Cents) });

/** Why a save failed, in words. */
export const FAILURE_WORDS = {
  network: "settings.network",
  saveFailed: "settings.saveFailed",
  full: "jobType.full",
  firstTrySaved: "settings.jobTypes.firstTrySaved",
  changed: "settings.jobTypes.changed",
  gone: "settings.jobTypes.gone",
  shareUnsure: "settings.jobTypes.shareUnsure",
  editSavedShareNot: "settings.jobTypes.editSavedShareNot",
  editSavedShareUnsure: "settings.jobTypes.editSavedShareUnsure",
  addSavedShareNot: "settings.jobTypes.addSavedShareNot",
  addSavedShareUnsure: "settings.jobTypes.addSavedShareUnsure",
} as const satisfies Record<JobTypeFailure, TextKey>;

/** "$120 to $250", "From $120", "Up to $250", "$120", or null for no price. */
export function usualPrice({
  priceMinCents: min,
  priceMaxCents: max,
}: Pick<JobType, "priceMinCents" | "priceMaxCents">): string | null {
  if (min === null && max === null) return null;
  if (max === null) return t("jobType.priceFrom", { price: priceText(min) });
  if (min === null) return t("jobType.priceUpTo", { price: priceText(max) });
  return min === max ? priceText(min) : priceRangeText(min, max);
}
