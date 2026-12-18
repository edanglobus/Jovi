// The storage side of FileRemover (B174): the nightly cleanup deletes files through the Storage
// port's `remove` (server key), never by deleting storage.objects rows. Errors pass through, so
// the queue retries the item.
import type { FileStorage } from "../../../../integrations/storage";
import type { FileRemover } from "../../application/ports";

export function createFileRemover(storage: FileStorage): FileRemover {
  return { remove: (input) => storage.remove(input) };
}
