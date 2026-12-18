import { type FileStorage, StorageUnavailable } from "./port";

/**
 * Staging and prod with no real Storage set up: every link answers unavailable (503), so no
 * phone gets a fake link it can't use (deny by default, like the database with no url).
 */
export function createUnavailableFileStorage(): FileStorage {
  return {
    signUpload: async () => {
      throw new StorageUnavailable("not_set_up");
    },
    signRead: async () => {
      throw new StorageUnavailable("not_set_up");
    },
    remove: async () => {
      throw new StorageUnavailable("not_set_up");
    },
  };
}
