// The storage side of FileRemover (B174): the nightly cleanup deletes files through the Storage
// remover port (server key, cleanup only), never by deleting storage.objects rows. Errors pass through, so
// the queue retries the item.
import type { StorageRemover } from "../../../../integrations/storage";
import type { FileRemover } from "../../application/ports";

export function createFileRemover(storage: StorageRemover): FileRemover {
  return { remove: (input) => storage.remove(input) };
}
