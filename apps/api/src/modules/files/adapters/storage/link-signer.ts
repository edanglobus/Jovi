// The storage integration as the files LinkSigner port: Storage errors become results, so the
// application never sees a vendor error.
import {
  type FileStorage,
  StorageRefused,
  StorageUnavailable,
} from "../../../../integrations/storage";
import type { LinkSigner, Signed } from "../../application/ports";

async function signed(run: () => Promise<{ url: string; expiresAt: string }>): Promise<Signed> {
  try {
    return { ok: true, link: await run() };
  } catch (error) {
    if (error instanceof StorageRefused) return { ok: false, error: "refused" };
    if (error instanceof StorageUnavailable) return { ok: false, error: "unavailable" };
    throw error;
  }
}

export function createLinkSigner(storage: FileStorage): LinkSigner {
  return {
    upload: ({ bucket, path }, accessToken) =>
      signed(() => storage.signUpload({ bucket, path, accessToken })),
    read: ({ bucket, path }, accessToken, seconds) =>
      signed(() => storage.signRead({ bucket, path, accessToken, seconds })),
  };
}
