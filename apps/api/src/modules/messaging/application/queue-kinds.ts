// Messaging's queue kinds (B201). System work only: the SQL plans each item, and none has
// a platform.queue_kinds row, so no caller can add one (B174). The SQL sets each delay too: 2 hours
// after a done close (messaging.plan_review_request), 60 minutes after the move on the way
// (messaging.plan_stuck_alert), 20 seconds after a tech's add (messaging.plan_job_added, B435),
// 19:00 business time (messaging.plan_evening_summaries, B294), 17:00 on the settle-up day
// (messaging.plan_settle_up_reminders, B809). An estimate's failed email runs at once
// (the trigger messaging.plan_estimate_email_failed, B532).
// Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
import { z } from "zod";
import { defineQueueKind } from "../../../platform/queue";

const jobPayload = z.object({ jobId: z.uuid() });

export const reviewRequestKind = defineQueueKind("messaging.review_request", {
  schema: jobPayload,
});
export const stuckJobAlertKind = defineQueueKind("messaging.stuck_job_alert", {
  schema: jobPayload,
});
export const jobAddedKind = defineQueueKind("messaging.job_added", {
  schema: jobPayload,
});
export const eveningSummaryKind = defineQueueKind("messaging.evening_summary", {
  schema: z.object({ day: z.iso.date() }),
});
export const settleUpReminderKind = defineQueueKind("messaging.settle_up_reminder", {
  schema: z.object({ day: z.iso.date() }),
});
// Planned every 15 minutes by pg_cron (messaging.plan_push_receipt_reads, B360): no payload,
// the handler asks the business's due tickets.
export const readPushReceiptsKind = defineQueueKind("messaging.read_push_receipts", {
  schema: z.object({}).strict(),
});

const estimateEmailFailedPayload = z.object({
  estimateId: z.uuid(),
  // null: the email was asked for before B532.
  emailId: z.uuid().nullable(),
});
export type EstimateEmailFailedPayload = z.infer<typeof estimateEmailFailedPayload>;
export const estimateEmailFailedKind = defineQueueKind("messaging.estimate_email_failed", {
  schema: estimateEmailFailedPayload,
});
