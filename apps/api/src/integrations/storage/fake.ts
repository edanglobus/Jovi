import { randomUUID } from "node:crypto";
import {
  type FileStorage,
  type LogoReader,
  type SignedLink,
  StorageRefused,
  type StorageRemover,
  StorageUnavailable,
  type StorageWriter,
  UPLOAD_LINK_SECONDS,
} from "./port";

export type FakeStorageCall =
  | { op: "signUpload"; bucket: string; path: string; accessToken: string }
  | {
      op: "signRead";
      bucket: string;
      path: string;
      accessToken: string;
      seconds: number;
      downloadName?: string;
    }
  | { op: "remove"; bucket: string; paths: string[] }
  | { op: "put"; bucket: string; path: string; bytes: Uint8Array; mimeType: string };

/** Every port in one fake, so a test sees every call in one list. */
export interface FakeFileStorage extends FileStorage, StorageRemover, StorageWriter {
  calls: FakeStorageCall[];
  /** Set to act out Storage saying no, having the file already (uploads) or being down; undefined signs again. */
  fail: "refused" | "already_there" | "unavailable" | undefined;
}

const link = (kind: string, bucket: string, path: string, seconds: number): SignedLink => ({
  url: `https://storage.fake.invalid/storage/v1/object/${kind}/${bucket}/${path}?token=fake-${randomUUID()}`,
  expiresAt: new Date(Date.now() + seconds * 1000).toISOString(),
});

/** Signs fake links and keeps every call. Used in tests and local dev. */
export function createFakeFileStorage(): FakeFileStorage {
  const storage: FakeFileStorage = {
    calls: [],
    fail: undefined,
    async signUpload({ bucket, path, accessToken }) {
      storage.calls.push({ op: "signUpload", bucket, path, accessToken });
      if (storage.fail === "already_there") throw new StorageRefused("sign_upload", 400, true);
      failIfSet("sign_upload");
      return link("upload/sign", bucket, path, UPLOAD_LINK_SECONDS);
    },
    async signRead({ bucket, path, accessToken, seconds, downloadName }) {
      const named = downloadName === undefined ? {} : { downloadName };
      storage.calls.push({ op: "signRead", bucket, path, accessToken, seconds, ...named });
      failIfSet("sign_read");
      const signed = link("sign", bucket, path, seconds);
      if (downloadName === undefined) return signed;
      return { ...signed, url: `${signed.url}&download=${encodeURIComponent(downloadName)}` };
    },
    async remove({ bucket, paths }) {
      storage.calls.push({ op: "remove", bucket, paths: [...paths] });
      failIfSet("remove");
    },
    async put({ bucket, path, bytes, mimeType }) {
      storage.calls.push({ op: "put", bucket, path, bytes, mimeType });
      failIfSet("put");
    },
  };
  const failIfSet = (step: string) => {
    if (storage.fail === "refused") throw new StorageRefused(step, 403);
    if (storage.fail === "unavailable") throw new StorageUnavailable(step, 503);
  };
  return storage;
}

export interface FakeLogoReaderCall {
  bucket: string;
  path: string;
  seconds: number;
}

export interface FakeLogoReader extends LogoReader {
  calls: FakeLogoReaderCall[];
  /** Each path whose bytes were asked. */
  reads: string[];
  /** Set to act out Storage saying no or being down; undefined signs again. */
  fail: "refused" | "unavailable" | undefined;
}

/** Signs fake logo read links, answers fake bytes and keeps every call (B148, B454). Used in tests. */
export function createFakeLogoReader(): FakeLogoReader {
  const reader: FakeLogoReader = {
    on: true,
    origin: "https://storage.fake.invalid",
    calls: [],
    reads: [],
    fail: undefined,
    async signRead({ bucket, path, seconds }) {
      reader.calls.push({ bucket, path, seconds });
      failIfSet();
      return link("sign", bucket, path, seconds);
    },
    async read({ path }) {
      reader.reads.push(path);
      failIfSet();
      return new TextEncoder().encode(`fake logo ${path}`);
    },
  };
  const failIfSet = () => {
    if (reader.fail === "refused") throw new StorageRefused("logo_read", 403);
    if (reader.fail === "unavailable") throw new StorageUnavailable("logo_read", 503);
  };
  return reader;
}
