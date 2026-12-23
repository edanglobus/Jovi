// The default tech share as typed, and its example job (B474): Settings and setup (B472) say the same.
import { type Cents, DEFAULT_LOCALE, EXAMPLE_JOB, exampleSplit, formatMoney } from "@jovi/shared";

/** How far − and + move the share. Any whole percent can be typed. */
export const SHARE_STEP = 5;

/** "45" -> 45; anything but a whole percent 0 to 100 -> null. */
export function shareOf(text: string): number | null {
  const typed = text.trim();
  return /^\d{1,3}$/.test(typed) && Number(typed) <= 100 ? Number(typed) : null;
}

const money = (cents: Cents) => formatMoney(cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

export const EXAMPLE_WORDS = {
  amount: money(EXAMPLE_JOB.amount),
  parts: money(EXAMPLE_JOB.partsCents),
} as const;

/** What the example job gives each side: "$91" and "$169" at 35%. */
export function exampleShares(percent: number): { tech: string; business: string } {
  const { techShare, businessKeeps } = exampleSplit(percent);
  return { tech: money(techShare), business: money(businessKeeps) };
}
