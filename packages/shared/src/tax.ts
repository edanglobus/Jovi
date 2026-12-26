// The tax on top of a price: one rule for jobs, estimates and invoices, as the database checks it (B718).
// Spec: agent-os/specs/2026-12-26-0900-tax-on-top
import type { Cents } from "./money";

/** `basisPoints` of `amount` (825 is 8.25%), half a cent up. No rate is no tax. */
export const taxOf = (amount: Cents, basisPoints: number | null | undefined): Cents =>
  Math.floor((amount * (basisPoints ?? 0) + 5000) / 10_000) as Cents;
