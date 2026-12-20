// Queue a large job-list export (B173). Counts the list as the caller, then saves the row and its
// queue item in one transaction; the file is built later by build-jobs-export.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import {
  EXPORT_MAX_JOBS,
  err,
  type JobFilters,
  ok,
  type QueueJobsExportBody,
  type Result,
  type SavedExport,
} from "@jovi/shared";
import { AppError } from "../../../platform/errors";
import { countOf } from "./export-jobs";
import type { JobListPort, SavedExportsRepo } from "./ports";
import { savedExport } from "./saved-export";

export const queueJobsExport =
  (deps: { searchJobs: JobListPort; exports: SavedExportsRepo }) =>
  async (
    userId: string,
    body: QueueJobsExportBody,
  ): Promise<Result<SavedExport, "export_too_large" | "taken" | "too_many">> => {
    const { id, ...filters } = body;
    // One row is enough: the totals count the whole list.
    const read = await deps.searchJobs(userId, { ...filters, limit: 1 });
    if (!read.ok) {
      throw new AppError({
        kind: "internal",
        code: "export_cursor_refused",
        message: "The job list refused a first page",
      });
    }
    const jobs = countOf(read.value.totals);
    if (jobs > EXPORT_MAX_JOBS) return err("export_too_large");
    const answer = await deps.exports.start(userId, {
      businessId: body.businessId,
      exportId: id,
      filters: filters satisfies JobFilters,
      jobs,
    });
    if (answer.outcome !== "started") return err(answer.outcome);
    return ok(savedExport(answer.export));
  };
