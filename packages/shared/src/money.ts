import { z } from "zod";
import { numberFormat } from "./format/kept-formats";

/** Money is always a whole number of cents. Never use floats for money. */
export type Cents = number & { readonly __brand: "Cents" };

export const centsSchema = z
  .number()
  .int()
  .transform((value) => value as Cents);

/** Turns dollars typed by a user (like "12.50") into cents. */
export function toCents(dollars: number): Cents {
  return Math.round(dollars * 100) as Cents;
}

// Commas only between groups of three: "12,50" (12.50 in many countries) must not read as 1,250.
const TYPED_DOLLARS = /^\$?\s*((?:\d+|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,2})?)$/;

/** "$1,250.50" -> 125050 cents; blank -> null; not money (or over 2 decimals) -> undefined. */
export function centsOfText(text: string): Cents | null | undefined {
  const typed = text.trim();
  if (typed === "") return null;
  const dollars = TYPED_DOLLARS.exec(typed)?.[1];
  return dollars === undefined ? undefined : toCents(Number(dollars.replaceAll(",", "")));
}

/**
 * Shows cents as money for a locale, like "$12.50" or "-$5.00".
 * trimZeroCents drops ".00" on whole amounts ("$180"), as the design's chips do.
 */
export function formatMoney(
  cents: Cents,
  locale = "en-US",
  currency = "USD",
  options: { trimZeroCents?: boolean } = {},
): string {
  const whole = options.trimZeroCents && cents % 100 === 0;
  return numberFormat(locale, {
    style: "currency",
    currency,
    ...(whole && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  }).format(cents / 100);
}
