// The tax on top of a price: one rule for jobs, estimates and invoices, as the database checks it (B718).
// Spec: agent-os/specs/2026-12-26-0900-tax-on-top
import type { Cents } from "./money";
import { basisPointsOfText, taxPercentText } from "./priced-form";

/** `basisPoints` of `amount` (825 is 8.25%), half a cent up. No rate is no tax. */
export const taxOf = (amount: Cents, basisPoints: number | null | undefined): Cents =>
  Math.floor((amount * (basisPoints ?? 0) + 5000) / 10_000) as Cents;

/** "8.25%" -> 825; blank, or only the "%" left, -> null; not a rate -> undefined. */
export const taxRateOfText = (typed: string): number | null | undefined =>
  /^\s*%?\s*$/.test(typed) ? null : basisPointsOfText(typed);

/** A saved rate as text to edit; no rate is an empty field. */
export const taxRateText = (basisPoints: number | null | undefined): string =>
  basisPoints == null ? "" : taxPercentText(basisPoints);
