import {
  type FileStorage,
  type StorageRemover,
  StorageUnavailable,
  type StorageWriter,
} from "./port";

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
  };
}

/** Every remove throws StorageUnavailable (staging and prod with no STORAGE_PROVIDER). */
export function createUnavailableStorageRemover(): StorageRemover {
  return {
    remove: async () => {
      throw new StorageUnavailable("not_set_up");
    },
  };
}

/** Every put throws StorageUnavailable (staging and prod with no STORAGE_PROVIDER). */
export function createUnavailableStorageWriter(): StorageWriter {
  return {
    put: async () => {
      throw new StorageUnavailable("not_set_up");
    },
  };
}
