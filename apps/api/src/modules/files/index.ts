// Module: files. Job files (photos, receipts) and the business logo (B148) kept in Supabase
// Storage: the row, live rights and short signed links; only a logo's bytes pass through the API.
// Publishes no events yet. Runs the nightly files.clean_storage queue item (B174).
// This file is the only public door into the module. Other modules import from here only.
import { z } from "zod";
import type { FileStorage, LogoReader, StorageRemover } from "../../integrations/storage";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import { defineQueueKind, type QueueHandlerEntry, queueHandler } from "../../platform/queue";
import type { RateLimits } from "../../platform/rate-limit";
import { makeLogoToken, readLogoToken } from "./adapters/crypto/logo-token";
import { createFilesRepo } from "./adapters/db/files.repo";
import { createLogosRepo } from "./adapters/db/logos.repo";
import { createStaleFilesRepo } from "./adapters/db/storage-cleanup.repo";
import { mountFileRoutes } from "./adapters/http/files.routes";
import { mountLogoPage } from "./adapters/http/logo.page";
import { createFileRemover } from "./adapters/storage/file-remover";
import { createLinkSigner, createLogoSigner } from "./adapters/storage/link-signer";
import {
  finishLogo,
  openLogoLink,
  readInvoiceLogo,
  readLogo,
  removeLogo,
  startLogo,
} from "./application/business-logo";
import { cleanStorage } from "./application/clean-storage";
import { closePhoto } from "./application/close-photo";
import { finishUpload } from "./application/finish-upload";
import { listJobFiles } from "./application/list-job-files";
import type { PhotoUses } from "./application/ports";
import { readLink } from "./application/read-link";
import { startUpload } from "./application/start-upload";

export { makeLogoToken, mountFileRoutes, mountLogoPage };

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

export function createFilesModule(deps: {
  db: Db;
  storage: FileStorage;
  rateLimits: RateLimits;
  /** For the logo link (B148) and the invoice PDF (B454) only; `off` with no key. */
  logoReader: LogoReader;
  /** Key and public https base of the links in customer emails (platform/config emailLinks). */
  emailLinks: { secret: string; publicApiUrl: string };
  /** The billing module: every finished job photo is counted (B684). */
  uses: PhotoUses;
  logger: Logger;
}) {
  const files = createFilesRepo(deps.db);
  const logos = createLogosRepo(deps.db);
  const signer = createLinkSigner(deps.storage);
  const reader = createLogoSigner(deps.logoReader);
  const { secret, publicApiUrl } = deps.emailLinks;
  return {
    startUpload: startUpload({ files, signer }),
    finishUpload: finishUpload({ files, uses: deps.uses, logger: deps.logger }),
    readLink: readLink({ files, signer }),
    listJobFiles: listJobFiles({ files }),
    closePhoto: closePhoto({ files, signer }),
    readLogo: readLogo({ logos, signer }),
    startLogo: startLogo({ logos, signer }),
    finishLogo: finishLogo({ logos, signer }),
    removeLogo: removeLogo({ logos }),
    openLogoLink: openLogoLink({
      logos,
      reader,
      readToken: (token) => readLogoToken(secret, token),
    }),
    /** Given only to the documents queue handler (B454, ADR 0015), never to a route. */
    readInvoiceLogo: readInvoiceLogo({ logos, reader }),
    /**
     * The stable logo link for customer emails and the receipt page; null while the reader is
     * off (they show the initials). Never log it.
     */
    logoUrl: (businessId: string, logoId: string): string | null =>
      reader.on ? `${publicApiUrl}/logo/${makeLogoToken(secret, businessId, logoId)}` : null,
    /** Where logo images load from (the logo link, then its redirect), for a page's CSP. */
    logoImageSources: (): string[] =>
      reader.on
        ? [
            new URL(publicApiUrl).origin,
            ...(deps.logoReader.origin ? [deps.logoReader.origin] : []),
          ]
        : [],
    rateLimits: deps.rateLimits,
  };
}
