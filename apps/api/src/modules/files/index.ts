// Module: files. Job files (photos, receipts) kept in Supabase Storage: the row, live rights
// and short signed links; the bytes never pass through the API. Publishes no events yet. Runs
// the nightly files.clean_storage queue item (B174).
// This file is the only public door into the module. Other modules import from here only.
import { z } from "zod";
import type { FileStorage, StorageRemover } from "../../integrations/storage";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import { defineQueueKind, type QueueHandlerEntry, queueHandler } from "../../platform/queue";
import type { RateLimits } from "../../platform/rate-limit";
import { createFilesRepo } from "./adapters/db/files.repo";
import { createStaleFilesRepo } from "./adapters/db/storage-cleanup.repo";
import { mountFileRoutes } from "./adapters/http/files.routes";
import { createFileRemover } from "./adapters/storage/file-remover";
import { createLinkSigner } from "./adapters/storage/link-signer";
import { cleanStorage } from "./application/clean-storage";
import { closePhoto } from "./application/close-photo";
import { finishUpload } from "./application/finish-upload";
import { listJobFiles } from "./application/list-job-files";
import { readLink } from "./application/read-link";
import { startUpload } from "./application/start-upload";

export { mountFileRoutes };

/**
 * Nightly storage cleanup of one business. pg_cron adds it (files.enqueue_storage_cleanup); it
 * has no platform.queue_kinds row, so no caller can. Payload `{}`: the row has the business.
 */
export const cleanStorageKind = defineQueueKind("files.clean_storage", {
  schema: z.object({}).strict(),
});

/** `remover` holds the secret key: only this job gets it, never the routes (ADR 0015). */
export function createStorageCleanup(deps: {
  db: Db;
  remover: StorageRemover;
  logger: Logger;
}): QueueHandlerEntry {
  return queueHandler(
    cleanStorageKind,
    cleanStorage({
      staleFiles: createStaleFilesRepo(deps.db),
      storage: createFileRemover(deps.remover),
      logger: deps.logger,
    }),
  );
}

export function createFilesModule(deps: { db: Db; storage: FileStorage; rateLimits: RateLimits }) {
  const files = createFilesRepo(deps.db);
  const signer = createLinkSigner(deps.storage);
  return {
    startUpload: startUpload({ files, signer }),
    finishUpload: finishUpload({ files }),
    readLink: readLink({ files, signer }),
    listJobFiles: listJobFiles({ files }),
    closePhoto: closePhoto({ files, signer }),
    rateLimits: deps.rateLimits,
  };
}
