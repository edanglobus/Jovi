// What the close screen does with the answer (F4). The numbers shown are the API's, never the
// app's own split. Spec: agent-os/specs/2026-12-14-1620-close-job-screens
import type { ApiResult, Cents, JobClose } from "@jovi/shared";

export type CloseOutcome =
  | { kind: "closed"; close: JobClose }
  /** 409 parts_above_amount_not_confirmed: ask the F4 question, then send with the flag. */
  | { kind: "confirm_parts" }
  /** The job moved on or is no longer the tech's. What they typed stays. */
  | { kind: "changed" }
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

export function closeOutcome(result: ApiResult<{ close: JobClose }>): CloseOutcome {
  if (result.ok) return { kind: "closed", close: result.value.close };
  const { code, message } = result.error;
  switch (code) {
    case "parts_above_amount_not_confirmed":
      return { kind: "confirm_parts" };
    case "illegal_status_change":
    case "not_found":
      return { kind: "changed" };
    case "service_unavailable":
      return { kind: "offline" };
    default:
      return { kind: "failed", error: { code, message } };
  }
}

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
