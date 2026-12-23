// What the close screen does with the answer (F4). The numbers shown are the API's, never the
// app's own split. Spec: agent-os/specs/2026-12-14-1620-close-job-screens
// What an answer means moved down to @jovi/shared, for the web too (B321).
import type { Cents, JobClose } from "@jovi/shared";

export { type CloseOutcome, closeOutcome } from "@jovi/shared";

export type BalanceMove = { kind: "owed_to_you" | "you_owe" | "none"; cents: Cents };

export type ClosedSummary =
  | { kind: "done"; keepCents: Cents; businessCents: Cents; move: BalanceMove }
  | { kind: "canceled" };

/** Signed ledger cents (positive: the business owes the tech) as words to show. */
export function balanceMove(cents: number): BalanceMove {
  if (cents > 0) return { kind: "owed_to_you", cents: cents as Cents };
  if (cents < 0) return { kind: "you_owe", cents: -cents as Cents };
  return { kind: "none", cents: 0 as Cents };
}

export function closedSummary(close: JobClose): ClosedSummary {
  if (!close.money) return { kind: "canceled" };
  return {
    kind: "done",
    keepCents: close.money.techShareCents as Cents,
    businessCents: close.money.businessShareCents as Cents,
    move: balanceMove(close.money.balanceChangeCents),
  };
}
