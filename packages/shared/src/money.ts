import { z } from "zod";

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

/** Shows cents as money for a locale, like "$12.50" or "-$5.00". */
export function formatMoney(cents: Cents, locale = "en-US", currency = "USD"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}
