import {
  type FileStorage,
  type LogoReader,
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

/**
 * The logo reader while it is off (B148, until issue #574 is answered): no logo links are made,
 * customers see the initials, invoice PDFs the name only, and nothing is ever signed.
 */
export function createOffLogoReader(): LogoReader {
  return {
    on: false,
    origin: null,
    signRead: async () => {
      throw new StorageUnavailable("logo_reader_off");
    },
    read: async () => {
      throw new StorageUnavailable("logo_reader_off");
    },
  };
}
