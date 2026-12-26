// The owner sends the receipt of a done job (B717). Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
import { err, ok } from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import type { ReceiptAsksRepo } from "./ports";

interface Deps {
  receiptAsks: ReceiptAsksRepo;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
}

/**
 * JobDone was written with the ask. Delivers it in the request (deliverDue never throws), then reads the
 * receipt again, so the answer already says that it went out.
 */
export const askReceipt =
  ({ receiptAsks, outbox }: Deps) =>
  async (
    userId: string,
    input: { businessId: string; jobId: string; customerEmail?: string | undefined },
    once: { key: string; requestHash: string },
  ) => {
    const asked = await receiptAsks.ask(userId, input, once);
    if (!asked.ok) return asked;
    await outbox.deliverDue(REQUEST_DELIVER_MAX);
    const now = await receiptAsks.state(userId, input.businessId, input.jobId);
    return now ? ok(now) : err("not_found" as const);
  };
