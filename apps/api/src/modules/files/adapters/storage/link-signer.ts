// The storage integration as the files LinkSigner port: Storage errors become results with
// their step and status, so the application never sees a vendor error and the route can log it.
import {
  type FileStorage,
  type LogoReader,
  StorageRefused,
  StorageUnavailable,
} from "../../../../integrations/storage";
import type { LinkSigner, LogoSigner, Signed } from "../../application/ports";

async function signed(run: () => Promise<{ url: string; expiresAt: string }>): Promise<Signed> {
  try {
    return { ok: true, link: await run() };
  } catch (error) {
    if (error instanceof StorageRefused)
      return { ok: false, failure: { reason: "refused", step: error.step, status: error.status } };
    if (error instanceof StorageUnavailable)
      return {
        ok: false,
        failure: { reason: "unavailable", step: error.step, status: error.status },
      };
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

/** The logo reader (B148) as the files LogoSigner port: read links only, `logos` only. */
export function createLogoSigner(reader: LogoReader): LogoSigner {
  return {
    on: reader.on,
    read: ({ bucket, path }, seconds) => {
      if (bucket !== "logos") throw new Error("The logo reader signs the logos bucket only");
      return signed(() => reader.signRead({ bucket, path, seconds }));
    },
  };
}
