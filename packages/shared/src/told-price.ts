// The price told on the phone next to the closing price (B795), so an owner notices a big difference.
// Spec: agent-os/specs/2026-12-26-2030-told-and-closed-price
import { type Cents, formatMoney } from "./money";

const text = (cents: number) =>
  formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

/** Both prices before tax, as text; null when none was told or they are the same. */
export function toldAndClosed(
  toldCents: number | null | undefined,
  closedCents: number | null,
): { told: string; closed: string } | null {
  if (toldCents == null || closedCents === null || toldCents === closedCents) return null;
  return { told: text(toldCents), closed: text(closedCents) };
}
