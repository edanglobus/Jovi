// The storage integration as the analytics export ports (B173): the signer uses the caller's
// token (request path), the writer the secret key (queue handler only, ADR 0015). Storage errors
// become results with their step and status, so no url, path or token reaches a log.
import {
  type FileStorage,
  StorageRefused,
  StorageUnavailable,
  type StorageWriter,
} from "../../../../integrations/storage";
import type { ExportFileWriter, ExportLink, ExportLinkSigner } from "../../application/ports";
import { EXPORT_MIME_TYPE } from "../../application/saved-export";

export function createExportLinkSigner(storage: FileStorage): ExportLinkSigner {
  return {
    async read({ bucket, path }, accessToken, seconds): Promise<ExportLink> {
      try {
        return { ok: true, link: await storage.signRead({ bucket, path, accessToken, seconds }) };
      } catch (error) {
        if (error instanceof StorageRefused || error instanceof StorageUnavailable) {
          const reason = error instanceof StorageRefused ? "refused" : "unavailable";
          return { ok: false, failure: { reason, step: error.step, status: error.status } };
        }
        throw error;
      }
    },
  };
}

/** Errors are thrown as they are (step and status only), so the queue retries. */
export function createExportFileWriter(writer: StorageWriter): ExportFileWriter {
  return {
    save: ({ bucket, path }, bytes, signal) =>
      writer.put({ bucket, path, bytes, mimeType: EXPORT_MIME_TYPE, signal }),
  };
}
