// The files.clean_storage queue item (B174): removes a business's stale files through the
// Storage port, a batch at a time, then marks the removed attachment rows. Idempotent: removed
// objects and marked rows are not answered again. Logs counts per bucket, never a path. Defense
// in depth: only paths under the business's own folder in the cleaned buckets ever reach
// `remove`, and a `receipts` file only with its deleted row (a deleted receipt's photo, Edan on
// #406), and a `logos` file only at exactly `<business>/<logo>` of its ended logo row (B318),
// and an `invoices` file only at exactly `<business>/<invoice>.pdf` of an erased invoice (B410),
// whatever the database answers; anything else is skipped and counted.
// Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup
import type { Logger } from "../../../platform/logger";
import type { QueueRun } from "../../../platform/queue";
import type { FileRemover, StaleFile, StaleFiles } from "./ports";

/** Files one batch reads and one `remove` call takes (the Storage API's own cap per call). */
const BATCH = 100;

/** Buckets this job removes any stale file from. */
const CLEANED = new Set(["exports", "imports", "job-media"]);
/** Buckets this job removes from only a deleted row's file: kept receipts' photos stay. */
const ROW_ONLY = new Set(["receipts"]);
/** Logo files: only at the exact path of their own ended logo row (B318). */
const LOGOS = "logos";
/** Invoice PDFs: only at the exact path of their own invoice (B410). */
const INVOICES = "invoices";

const key = (file: StaleFile) => `${file.bucket}/${file.path}`;

/** Paths of each bucket, in answer order. */
function groupByBucket(files: StaleFile[]): Map<string, string[]> {
  const byBucket = new Map<string, string[]>();
  for (const file of files) {
    const paths = byBucket.get(file.bucket) ?? [];
    paths.push(file.path);
    byBucket.set(file.bucket, paths);
  }
  return byBucket;
}

export function cleanStorage(deps: {
  staleFiles: StaleFiles;
  storage: FileRemover;
  logger: Logger;
}): QueueRun<Record<string, never>> {
  /** Removes one batch and marks its rows. Throws on a Storage error, before any mark. */
  const removeBatch = async (
    businessId: string,
    files: StaleFile[],
    signal: AbortSignal,
    removed: Record<string, number>,
  ) => {
    for (const [bucket, paths] of groupByBucket(files)) {
      await deps.storage.remove({ bucket, paths, signal });
      removed[bucket] = (removed[bucket] ?? 0) + paths.length;
    }
    const ids = files.flatMap((file) => (file.attachmentId ? [file.attachmentId] : []));
    if (ids.length > 0) await deps.staleFiles.markRemoved(businessId, ids);
    const logoIds = files.flatMap((file) => (file.logoId ? [file.logoId] : []));
    if (logoIds.length > 0) await deps.staleFiles.markLogosRemoved(businessId, logoIds);
  };

  return async (item, { signal }) => {
    const removed: Record<string, number> = {};
    // Paths this run already removed: a batch with nothing new stops the loop, so a file Storage
    // keeps answering never spins the item until its time limit.
    const done = new Set<string>();
    const own = (file: StaleFile) => {
      if (file.bucket === LOGOS)
        return file.logoId !== null && file.path === `${item.businessId}/${file.logoId}`;
      if (file.bucket === INVOICES)
        return file.invoiceId !== null && file.path === `${item.businessId}/${file.invoiceId}.pdf`;
      const cleaned =
        CLEANED.has(file.bucket) || (ROW_ONLY.has(file.bucket) && file.attachmentId !== null);
      return cleaned && file.path.startsWith(`${item.businessId}/`);
    };
    let skipped = 0;
    for (;;) {
      // Aborted (time limit or shutdown): throw, so the queue retries instead of marking done.
      signal.throwIfAborted();
      const files = await deps.staleFiles.list(item.businessId, BATCH);
      const fresh = files.filter((file) => !done.has(key(file)));
      if (fresh.length === 0) break;
      const safe = fresh.filter(own);
      skipped += fresh.length - safe.length;
      if (safe.length > 0) await removeBatch(item.businessId, safe, signal, removed);
      for (const file of fresh) done.add(key(file));
    }
    if (skipped > 0) {
      deps.logger.warn("storage cleanup skipped files", { businessId: item.businessId, skipped });
    }
    deps.logger.info("storage cleaned", { businessId: item.businessId, removed, skipped });
  };
}
