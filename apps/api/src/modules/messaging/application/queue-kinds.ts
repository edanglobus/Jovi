// Messaging's queue kinds (B201). System work only: the SQL plans each item, and neither kind
// has a platform.queue_kinds row, so no caller can add one (B174).
// Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
import { z } from "zod";
import { defineQueueKind } from "../../../platform/queue";

const jobPayload = z.object({ jobId: z.uuid() });

/** Runs this long after a done close (messaging.plan_review_request, product spec F6). */
export const REVIEW_REQUEST_DELAY_MINUTES = 120;
/** Runs this long after a job went on the way: then it is stuck (F3, jobs.stuck_since). */
export const STUCK_ALERT_DELAY_MINUTES = 60;

export const reviewRequestKind = defineQueueKind("messaging.review_request", {
  schema: jobPayload,
});
export const stuckJobAlertKind = defineQueueKind("messaging.stuck_job_alert", {
  schema: jobPayload,
});
