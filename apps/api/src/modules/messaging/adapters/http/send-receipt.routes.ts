// POST /v1/jobs/{jobId}/send-receipt (B717). Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
import { sendReceipt } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, conflict, notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { requestHash } from "../../../../platform/idempotency";
import type { askReceipt } from "../../application/ask-receipt";
import type { ReceiptRefusal } from "../../application/ports";

export interface SendReceiptRouteDeps {
  askReceipt: ReturnType<typeof askReceipt>;
}

const unprocessable = (code: string, message: string) =>
  new AppError({ kind: "unprocessable", code, message });

const refusals: Record<ReceiptRefusal | "idempotency_key_reused", () => AppError> = {
  not_found: () => notFound("not_found", "Not found"),
  illegal: () => conflict("illegal_status_change", "Only a done job has a receipt"),
  job_invoiced: () => conflict("job_invoiced", "This job's invoice was emailed to the customer"),
  no_customer_email: () =>
    unprocessable("no_customer_email", "Add the customer's email before sending"),
  no_business_address: () =>
    unprocessable("no_business_address", "Add the business address before sending"),
  idempotency_key_reused: () =>
    conflict(
      "idempotency_key_reused",
      "This Idempotency-Key was used for another request. Make a new key for each action",
    ),
};

export function mountSendReceiptRoute(app: Hono<AppEnv>, deps: SendReceiptRouteDeps) {
  mountRoute(app, sendReceipt, async ({ caller, params, body, idempotencyKey }) => {
    assertCan(caller, body.businessId, "job.change_amount_after_close");
    const sent = await deps.askReceipt(
      caller.userId,
      { ...body, jobId: params.jobId },
      { key: idempotencyKey, requestHash: requestHash(sendReceipt.id, { params, body }) },
    );
    if (sent.ok) return { receipt: sent.value };
    throw refusals[sent.error]();
  });
}
