// Analytics' queue kind (B173): build one saved job-list export. Its platform.queue_kinds row
// (20261220191100) needs export.run, so the requester is checked again at claim (B225).
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import { z } from "zod";
import { defineQueueKind } from "../../../platform/queue";

/** Ids only: the filters stay on the row (scale-1000.md). */
export const exportJobsKind = defineQueueKind("analytics.export_jobs", {
  schema: z.object({ exportId: z.uuid() }).strict(),
});
