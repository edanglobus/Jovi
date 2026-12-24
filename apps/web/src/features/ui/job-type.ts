// What setup and Settings, Job types both check on a job type (B475, from setup B285): the name, the
// price range, a typed percent. The API checks it all again.
import {
  type Cents,
  centsOfText,
  formatMoney,
  JOB_TYPE_NAME_MAX,
  MAX_QUOTED_PRICE_CENTS,
  oneLine,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";

/** A job type added on the web gets the pack's "Other" look and length: no page picks them yet. */
export const ADDED_ICON = "wrench";
export const ADDED_MINUTES = 60;

/** Saved cents as the price box shows them: "$1,800", or "" for no price. */
export const priceText = (cents: number | null): string =>
  cents === null ? "" : formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

export function nameLine(typed: string): TextKey | undefined {
  const name = oneLine(typed);
  if (name === "") return "jobType.nameMissing";
  // UTF-16 length, as the API counts it.
  return name.length > JOB_TYPE_NAME_MAX ? "jobType.nameTooLong" : undefined;
}

/** The line of a price range typed in dollars; blank = no price. */
export function priceLine(typed: { min: string; max: string }): TextKey | undefined {
  const min = centsOfText(typed.min);
  const max = centsOfText(typed.max);
  if (min === undefined || max === undefined) return "jobType.priceInvalid";
  if ((min ?? 0) > MAX_QUOTED_PRICE_CENTS || (max ?? 0) > MAX_QUOTED_PRICE_CENTS) {
    return "jobType.priceTooHigh";
  }
  if (min !== null && max !== null && min > max) return "jobType.minAboveMax";
  return undefined;
}

/** A line's words (the price limit filled in). */
export const lineText = (key: TextKey): string =>
  t(key, { max: formatMoney(MAX_QUOTED_PRICE_CENTS as Cents) });

const PERCENT_MAX = 100;

/** `40` or `40%` (spaces trimmed) is 40; blank is null; anything else undefined (not a percent). */
export function percentOfText(text: string): number | null | undefined {
  const trimmed = text.trim().replace(/\s*%$/, "");
  if (trimmed === "") return text.trim() === "" ? null : undefined;
  if (!/^\d{1,3}$/.test(trimmed)) return undefined;
  const percent = Number(trimmed);
  return percent <= PERCENT_MAX ? percent : undefined;
}

/** A saved percent as the box shows it. */
export const percentText = (percent: number | null) => (percent === null ? "" : `${percent}%`);
