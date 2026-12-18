// Public API of the storage integration (B170). Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createFakeFileStorage } from "./fake";
import type { FileStorage } from "./port";
import { createSupabaseFileStorage } from "./supabase";
import { createUnavailableFileStorage } from "./unavailable";

export type { FakeFileStorage, FakeStorageCall } from "./fake";
export type { FileStorage, SignedLink } from "./port";
export { StorageRefused, StorageUnavailable } from "./port";
export { createFakeFileStorage, createSupabaseFileStorage };

/**
 * STORAGE_PROVIDER=supabase: Supabase Storage (config checks the url and key). Else the fake in
 * local and dev, and in staging and prod every link answers 503 (config can't require supabase
 * yet: the cloud has no publishable key, so the API would not start).
 */
export function createFileStorage(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): FileStorage {
  if (config.STORAGE_PROVIDER !== "supabase") {
    const cloud = config.APP_ENV === "staging" || config.APP_ENV === "prod";
    return cloud ? createUnavailableFileStorage() : createFakeFileStorage();
  }
  if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("STORAGE_PROVIDER=supabase needs SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY");
  }
  return createSupabaseFileStorage({
    url: config.SUPABASE_URL,
    publishableKey: config.SUPABASE_PUBLISHABLE_KEY,
    secretKey: config.SUPABASE_SECRET_KEY,
    fetch: deps.fetch ?? globalThis.fetch,
  });
}
