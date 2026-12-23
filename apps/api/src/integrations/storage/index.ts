// Public API of the storage integration (B170). Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import { createFakeFileStorage, createFakeLogoReader } from "./fake";
import type { FileStorage, LogoReader, StorageRemover, StorageWriter } from "./port";
import {
  createSupabaseFileStorage,
  createSupabaseLogoReader,
  createSupabaseStorageRemover,
  createSupabaseStorageWriter,
} from "./supabase";
import {
  createOffLogoReader,
  createUnavailableFileStorage,
  createUnavailableStorageRemover,
  createUnavailableStorageWriter,
} from "./unavailable";

export type { FakeFileStorage, FakeLogoReader, FakeStorageCall } from "./fake";
export type { FileStorage, LogoReader, SignedLink, StorageRemover, StorageWriter } from "./port";
export { StorageRefused, StorageUnavailable } from "./port";
export { type Signed, type SignedUpload, signed, signedRead } from "./signed";
export {
  createFakeFileStorage,
  createFakeLogoReader,
  createOffLogoReader,
  createSupabaseFileStorage,
  createSupabaseStorageRemover,
};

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
    fetch: deps.fetch ?? globalThis.fetch,
  });
}

/**
 * The remover with the secret key, for the nightly cleanup only (B174, ADR 0015); never give it
 * to request-path code. Same provider choice as createFileStorage.
 */
export function createStorageRemover(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): StorageRemover {
  if (config.STORAGE_PROVIDER !== "supabase") {
    const cloud = config.APP_ENV === "staging" || config.APP_ENV === "prod";
    return cloud ? createUnavailableStorageRemover() : createFakeFileStorage();
  }
  if (!config.SUPABASE_URL) throw new Error("STORAGE_PROVIDER=supabase needs SUPABASE_URL");
  return createSupabaseStorageRemover({
    url: config.SUPABASE_URL,
    secretKey: config.SUPABASE_SECRET_KEY,
    fetch: deps.fetch ?? globalThis.fetch,
  });
}

/**
 * The writer with the secret key, for the queue handlers that save a built file only (exports
 * B173, invoice PDFs B410, ADR 0015); never give it to request-path code. Same provider choice as createFileStorage.
 */
export function createStorageWriter(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): StorageWriter {
  if (config.STORAGE_PROVIDER !== "supabase") {
    const cloud = config.APP_ENV === "staging" || config.APP_ENV === "prod";
    return cloud ? createUnavailableStorageWriter() : createFakeFileStorage();
  }
  if (!config.SUPABASE_URL) throw new Error("STORAGE_PROVIDER=supabase needs SUPABASE_URL");
  return createSupabaseStorageWriter({
    url: config.SUPABASE_URL,
    secretKey: config.SUPABASE_SECRET_KEY,
    fetch: deps.fetch ?? globalThis.fetch,
  });
}

/**
 * The logo reader with the secret key, for the files module only (B318, ADR 0015 fourth use).
 * Supabase with an sb_secret_ key: the real reader. Anything else: off in every env, so
 * customers see the initials, never a broken image. Never the legacy service_role JWT.
 */
export function createLogoReader(
  config: Config,
  deps: { fetch?: typeof globalThis.fetch } = {},
): LogoReader {
  const key = config.SUPABASE_SECRET_KEY;
  if (config.STORAGE_PROVIDER !== "supabase" || !config.SUPABASE_URL) return createOffLogoReader();
  if (!key?.startsWith("sb_secret_")) return createOffLogoReader();
  return createSupabaseLogoReader({
    url: config.SUPABASE_URL,
    secretKey: key,
    fetch: deps.fetch ?? globalThis.fetch,
  });
}
