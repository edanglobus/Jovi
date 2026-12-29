// What both apps' Send receipt decides the same way (B717). No words here: each app has its own.
// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
import type { JobDetail } from "./contract/jobs";

/** The owner's right on a done job, as `sendReceipt` asks. */
const SEND_RECEIPT = "job.change_amount_after_close";
/** messaging.ask_receipt takes a new ask when the last one has had no outcome for this long. */
const NO_OUTCOME_MS = 24 * 60 * 60 * 1000;

export type ReceiptStand =
  | { state: "never" | "onItsWay" | "failed" }
  | { state: "waits"; until: string }
  | { state: "sent"; at: string };

export type ReceiptView = ReceiptStand & {
  /** The customer's saved email; null: the owner types one. */
  to: string | null;
  canSend: boolean;
};

type ReceiptJob = Pick<
  JobDetail,
  "status" | "receipt" | "receiptWaitsUntil" | "receiptFailedAt" | "notPaid"
>;

function standOf(job: ReceiptJob, now: Date): ReceiptStand {
  const { askedAt = null, sentAt = null } = job.receipt ?? {};
  if (sentAt) return { state: "sent", at: sentAt };
  if (job.receiptFailedAt) return { state: "failed" };
  if (job.receiptWaitsUntil) return { state: "waits", until: job.receiptWaitsUntil };
  const isFresh = askedAt !== null && now.getTime() - Date.parse(askedAt) < NO_OUTCOME_MS;
  return { state: isFresh ? "onItsWay" : "never" };
}

/** null: no receipt to send here (not done, not paid, invoiced instead, or not this person's to send). */
export function receiptView(
  job: ReceiptJob,
  actions: readonly string[],
  now: Date,
): ReceiptView | null {
  const { receipt, status } = job;
  // A receipt says that it was paid (B933).
  if (job.notPaid) return null;
  if (status !== "done" || !receipt || receipt.invoiced || !actions.includes(SEND_RECEIPT)) {
    return null;
  }
  const stand = standOf(job, now);
  const canSend = stand.state !== "onItsWay" && stand.state !== "waits";
  return { ...stand, to: receipt.to, canSend };
}

/**
 * Why a send was refused. `changed`: the job is not as it shows, so it is read again; `failed`: the
 * same press may be sent again.
 */
export type ReceiptProblem = "noEmail" | "noAddress" | "limited" | "changed" | "failed";

export function receiptProblem(code: string | null): ReceiptProblem {
  switch (code) {
    case "no_customer_email":
      return "noEmail";
    case "no_business_address":
      return "noAddress";
    case "rate_limited":
      return "limited";
    case "job_invoiced":
    case "illegal_status_change":
    case "not_found":
    case "permission_denied":
      return "changed";
    default:
      return "failed";
  }
}
