// Module: files. Job files (photos, receipts) kept in Supabase Storage: the row, live rights
// and short signed links; the bytes never pass through the API. Publishes no events yet.
// This file is the only public door into the module. Other modules import from here only.
import type { FileStorage } from "../../integrations/storage";
import type { Db } from "../../platform/db";
import type { RateLimits } from "../../platform/rate-limit";
import { createFilesRepo } from "./adapters/db/files.repo";
import { mountFileRoutes } from "./adapters/http/files.routes";
import { createLinkSigner } from "./adapters/storage/link-signer";
import { finishUpload } from "./application/finish-upload";
import { listJobFiles } from "./application/list-job-files";
import { readLink } from "./application/read-link";
import { startUpload } from "./application/start-upload";

export { mountFileRoutes };

export function createFilesModule(deps: { db: Db; storage: FileStorage; rateLimits: RateLimits }) {
  const files = createFilesRepo(deps.db);
  const signer = createLinkSigner(deps.storage);
  return {
    startUpload: startUpload({ files, signer }),
    finishUpload: finishUpload({ files }),
    readLink: readLink({ files, signer }),
    listJobFiles: listJobFiles({ files }),
    rateLimits: deps.rateLimits,
  };
}
