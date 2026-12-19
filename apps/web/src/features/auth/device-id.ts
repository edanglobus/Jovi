// This browser's random id (B262): made once, kept in device storage, sent with each log in so
// the API can tell a new device. Never a fingerprint. Storage failing never blocks a log in.
import { isUuid } from "@jovi/shared";
import type { DeviceStorage } from "./device-storage";

const KEY = "jovi.device-id";

export interface DeviceId {
  /** The kept id, made now on the first ask; null when storage can't keep one. */
  get(): string | null | Promise<string | null>;
}

export function createDeviceId(storage: DeviceStorage, newId: () => string): DeviceId {
  return {
    get() {
      try {
        const kept = storage.getItem(KEY);
        // A value someone changed by hand would fail the API's UUID check: make a new one.
        if (kept !== null && isUuid(kept)) return kept;
        const id = newId();
        storage.setItem(KEY, id);
        return id;
      } catch (error) {
        // A fixed line and the error's name, never the id.
        console.warn("device id storage failed", error instanceof Error ? error.name : "unknown");
        return null;
      }
    },
  };
}
