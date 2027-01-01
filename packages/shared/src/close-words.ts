// Closing a job the person did themselves, in both apps (B903, B905): "How did Lucy pay $160?" with what they
// keep, and what is said once it is closed. The numbers are the API's, never an app's own.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page)

import { hasNoSplit } from "./close-job";
import { DEFAULT_LOCALE } from "./constants/locales";
import type { PaymentMethod } from "./contract/jobs";
import type { ClosePreview } from "./contract/ledger";
import { firstNameOf } from "./first-name";
import type { TextEntry, TextParams } from "./i18n/translator";
import { type Cents, formatMoney } from "./money";

/** Both apps spread these into their `en.ts`. */
export const closeWordTexts = {
  "close.ask.title": "How did {name} pay {amount}?",
  "close.ask.titleNoName": "How did they pay {amount}?",
  "close.ask.keep": "You keep {amount}",
  "close.ask.loss": "This job loses money. You pay {amount} on top.",
  "close.ask.allYours": "You did this job, so all of it goes to the business",
  "close.ask.partsUsed": "Parts used",
  "close.ask.different": "The amount was different",
  "close.end.yours": "is yours. The job is closed.",
  "close.end.cameIn": "came in. The job is closed.",
  "close.end.title": "The job is closed",
  "close.end.loss": "It lost money. You pay {amount} on top.",
  "close.end.nothing": "There is nothing for you to keep from this one.",
  "close.end.paidNothing": "The customer paid nothing.",
  "close.end.free": "The customer paid nothing, so there is nothing to split.",
  "close.end.gives": "The business gives you {amount}.",
  "close.end.give": "You give the business {amount}.",
} satisfies Record<string, TextEntry>;

/** Every way to pay in every question about it, in both apps (B957); "Not paid yet" is the sixth tile where it can be said. */
export const PAY_WAYS = [
  "cash",
  "card",
  "zelle",
  "venmo",
  "check",
] as const satisfies readonly PaymentMethod[];

/** Each app's own translator. */
export type CloseWordT = (key: keyof typeof closeWordTexts, params?: TextParams) => string;

/** The API's split: of a close, or of the preview it answered before. */
export type SplitMoney = Pick<ClosePreview, "amountCents" | "taxCents" | "techShareCents"> &
  Parameters<typeof hasNoSplit>[0];

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);

/** Short, as in the question: "$160". What someone keeps always has its cents. */
export function closeAskTitle(customerName: string | null, paysCents: number, t: CloseWordT) {
  const amount = formatMoney(paysCents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });
  const name = firstNameOf(customerName ?? "");
  return name ? t("close.ask.title", { name, amount }) : t("close.ask.titleNoName", { amount });
}

/** Under the question: what they keep. */
export function closeAskLine(split: SplitMoney, t: CloseWordT): string {
  if (hasNoSplit(split)) return t("close.ask.allYours");
  const { techShareCents: share } = split;
  return t(share < 0 ? "close.ask.loss" : "close.ask.keep", { amount: money(share) });
}

export type ClosedWords = { title: string; line: string; notes: string[] };

/** Ledger cents, positive: the business owes the tech. */
function moveNote(cents: number, t: CloseWordT): string[] {
  if (cents === 0) return [];
  return [t(cents > 0 ? "close.end.gives" : "close.end.give", { amount: money(cents) })];
}

/** What is theirs, big. Zero and a loss are said in words: a big "$0.00" or a minus is no good news. `say`: other
 * words for a close that still waits on the phone. */
export function closedWords(
  split: SplitMoney,
  t: CloseWordT,
  say = {
    title: t("close.end.title"),
    yours: t("close.end.yours"),
    cameIn: t("close.end.cameIn"),
  },
): ClosedWords {
  const total = split.amountCents + (split.taxCents ?? 0);
  const { title } = say;
  if (hasNoSplit(split)) {
    return total === 0
      ? { title, line: t("close.end.paidNothing"), notes: [] }
      : { title: money(total), line: say.cameIn, notes: [] };
  }
  const keep = split.techShareCents;
  const notes = moveNote(split.balanceChangeCents, t);
  if (keep > 0) return { title: money(keep), line: say.yours, notes };
  if (keep < 0) return { title, line: t("close.end.loss", { amount: money(keep) }), notes };
  return { title, line: t(total === 0 ? "close.end.free" : "close.end.nothing"), notes };
}
