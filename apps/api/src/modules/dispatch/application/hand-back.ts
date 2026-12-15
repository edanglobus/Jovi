// Hand back (B115): the tech who holds a job gives it back before arriving, with a reason. The
// database moves it to Unassigned and notifies the office in the same transaction.
// Spec: agent-os/specs/2026-12-15-1025-hand-back
import type { Result } from "@jovi/shared";
import type { OutboxDeliverer } from "../../../platform/outbox";
import type { HandBackRepo } from "./ports";

export type HandBackError = "not_found" | "illegal_status_change" | "idempotency_key_reused";

/** Rows one hand-back delivers; the timer takes the rest. Technical default, as for offers. */
const REQUEST_DELIVER_MAX = 5;

export const handBackJob =
  ({
    handBacks,
    outbox,
  }: {
    handBacks: HandBackRepo;
    outbox: Pick<OutboxDeliverer, "deliverDue">;
  }) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; reason: string },
    once: { key: string; requestHash: string },
  ): Promise<Result<undefined, HandBackError>> => {
    const saved = await handBacks.handBack(userId, { ...input, ...once });
    switch (saved) {
      case "handed_back":
        // The office push waits in the outbox: send it now, while Cloud Run gives the CPU.
        // deliverDue never throws; the timer retries.
        await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return { ok: true, value: undefined };
      case "repeat":
        return { ok: true, value: undefined };
      case "not_found":
        return { ok: false, error: "not_found" };
      case "illegal":
        return { ok: false, error: "illegal_status_change" };
      case "reused":
        return { ok: false, error: "idempotency_key_reused" };
    }
  };
