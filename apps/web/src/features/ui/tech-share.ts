// The example job of the default tech share (B474): Settings and setup (B472) say the same.
import { type Cents, DEFAULT_LOCALE, EXAMPLE_JOB, exampleSplit, formatMoney } from "@jovi/shared";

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
