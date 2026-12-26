// The words of the settle-up day push, shown on a locked phone (B809).
// Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
import { type Cents, formatMoney } from "@jovi/shared";
import type { OpenBalance } from "./ports";

const SHOWN = 3;
const money = (cents: number) =>
  formatMoney(Math.abs(cents) as Cents, "en-US", "USD", { trimZeroCents: true });

function balanceWords({ techName, balanceCents }: OpenBalance): string {
  // The same words as person.removed in the apps.
  const name = techName ?? "Removed person";
  return balanceCents < 0
    ? `${name} owes you ${money(balanceCents)}`
    : `You owe ${name} ${money(balanceCents)}`;
}

/** "Dani owes you $310 · You owe Mike $120", biggest first, without the reader's own balance. */
export function settleUpReminderText(
  businessName: string,
  balances: readonly OpenBalance[],
  readerId: string,
): { title: string; body: string } {
  const others = balances
    .filter(({ techId }) => techId !== readerId)
    .sort((a, b) => Math.abs(b.balanceCents) - Math.abs(a.balanceCents));
  const more = others.length - SHOWN;
  const parts = others.slice(0, SHOWN).map(balanceWords);
  if (more > 0) parts.push(`${more} more`);
  return { title: `Settle-up day at ${businessName}`, body: parts.join(" · ") };
}
