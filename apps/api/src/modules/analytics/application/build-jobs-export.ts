// Queue handler of 'analytics.export_jobs' (B173): builds the same workbook as exportJobs, as
// the person who asked, saves it to the `exports` bucket and marks the row ready (the database
// then writes their export_ready notice). Spec: agent-os/specs/2026-12-20-1910-large-export-queue
import { EXPORT_MAX_JOBS, jobFiltersSchema } from "@jovi/shared";
import type { Logger } from "../../../platform/logger";
import type { QueueItem } from "../../../platform/queue";
import { countOf, type ExportJobsDeps, jobsExportFile } from "./export-jobs";
import type { ExportFileWriter, SavedExportsRepo } from "./ports";
import { exportTarget } from "./saved-export";

interface Deps extends ExportJobsDeps {
  exports: SavedExportsRepo;
  writer: ExportFileWriter;
  logger: Logger;
}

/**
 * Idempotent: an export no longer building is left alone, and the upload replaces the same
 * path. A database or Storage error throws, so the queue retries (then parks; the 60 minute rule
 * shows failed). Logs the exportId, businessId, jobs count and outcome only: never a filter, a
 * name, the path or a url.
 */
export const buildJobsExport =
  (deps: Deps) =>
  async (item: QueueItem<{ exportId: string }>, { signal }: { signal: AbortSignal }) => {
    const { exportId } = item.payload;
    const { businessId } = item;
    const log = deps.logger.child({ queueItemId: item.id, exportId, businessId });

    const stored = await deps.exports.toBuild(businessId, exportId);
    if (stored === null) {
      log.warn("export skipped", { outcome: "not_found" });
      return;
    }
    if (stored.state !== "building") {
      log.info("export skipped", { outcome: `already_${stored.state}`, jobs: stored.jobs });
      return;
    }
    // Saved by the queue route from a checked body; a row that no longer parses is a bug.
    const filters = jobFiltersSchema.safeParse(stored.filters);
    if (!filters.success) throw new Error(`saved filters of export ${exportId} do not parse`);
    // Only business of the row: a queued export is for one business. Its audit row is keyed on
    // the export id, so a retry after Storage or finish failed keeps one row (LE14).
    const built = await jobsExportFile(
      deps,
      stored.requestedBy,
      { ...filters.data, businessId },
      EXPORT_MAX_JOBS,
      (totals) => deps.exports.recordRun(stored.requestedBy, businessId, exportId, countOf(totals)),
    );
    if (!built.ok) {
      // Too many jobs now, or the requester left the business (not_found): no file, failed.
      await deps.exports.fail(businessId, exportId);
      log.info("export failed", { outcome: "failed", reason: built.error, jobs: stored.jobs });
      return;
    }
    signal.throwIfAborted();
    const { file, totals } = built.value;
    await deps.writer.save(exportTarget(businessId, exportId), file, signal);
    const outcome = await deps.exports.finish(businessId, exportId, file.length);
    // failed: a late retry past EXPORT_GIVE_UP_MINUTES (the API already showed failed).
    log.info("export finished", { outcome, jobs: countOf(totals) });
  };
