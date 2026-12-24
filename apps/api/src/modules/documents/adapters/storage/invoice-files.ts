// The storage integration as the documents ports (B410): the signer uses the caller's token
// (request path), the writer the secret key (queue handler only, ADR 0015).
import { type FileStorage, type StorageWriter, signedRead } from "../../../../integrations/storage";
import type { InvoiceFileWriter, InvoiceLinkSigner } from "../../application/ports";

export function createInvoiceLinkSigner(storage: FileStorage): InvoiceLinkSigner {
  return {
    read: ({ bucket, path, downloadName }, accessToken, seconds) =>
      signedRead(() => storage.signRead({ bucket, path, accessToken, seconds, downloadName })),
  };
}

/** Errors are thrown as they are (step and status only), so the queue retries. */
export function createInvoiceFileWriter(writer: StorageWriter): InvoiceFileWriter {
  return {
    save: ({ bucket, path }, bytes, signal) =>
      writer.put({ bucket, path, bytes, mimeType: "application/pdf", signal }),
  };
}
