// This install's random id (B262): made once, kept in device storage, sent with each log in so
// the API can tell a new device. Never a hardware id. Storage failing never blocks a log in.
import type { DeviceStorage } from "./device-storage";

const KEY = "jovi.device-id";

export interface DeviceId {
  /** The kept id, made now on the first ask; null when storage can't keep one. */
  get(): Promise<string | null>;
}

export function createDeviceId(storage: DeviceStorage, newId: () => string): DeviceId {
  return {
    async get() {
      try {
        const kept = await storage.getItem(KEY);
        if (kept) return kept;
        const id = newId();
        await storage.setItem(KEY, id);
        return id;
      } catch (error) {
        // No logger in the app yet: a fixed line and the error's name, never the id.
        console.warn("device id storage failed", error instanceof Error ? error.name : "unknown");
        return null;
      }
    },
  };
}
