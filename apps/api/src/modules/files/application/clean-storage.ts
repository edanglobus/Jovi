// The files.clean_storage queue item (B174): removes a business's stale files through the
// Storage port, a batch at a time, then marks the removed attachment rows. Idempotent: removed
// objects and marked rows are not answered again. Logs counts per bucket, never a path.
// Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup
import type { Logger } from "../../../platform/logger";
import type { QueueRun } from "../../../platform/queue";
import type { FileRemover, StaleFile, StaleFiles } from "./ports";

/** Files one batch reads and one `remove` call takes (the Storage API's own cap per call). */
const BATCH = 100;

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
  };

  return async (item, { signal }) => {
    const removed: Record<string, number> = {};
    // Paths this run already removed: a batch with nothing new stops the loop, so a file Storage
    // keeps answering never spins the item until its time limit.
    const done = new Set<string>();
    while (!signal.aborted) {
      const files = await deps.staleFiles.list(item.businessId, BATCH);
      const fresh = files.filter((file) => !done.has(key(file)));
      if (fresh.length === 0) break;
      await removeBatch(item.businessId, fresh, signal, removed);
      for (const file of fresh) done.add(key(file));
    }
    deps.logger.info("storage cleaned", { businessId: item.businessId, removed });
  };
}
