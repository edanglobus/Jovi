// The storage integration as the files LinkSigner port: Storage errors become results with
// their step and status, so the application never sees a vendor error and the route can log it.
import { err, ok } from "@jovi/shared";
import {
  type FileStorage,
  type LogoReader,
  StorageRefused,
  StorageUnavailable,
  signed,
  signedRead,
} from "../../../../integrations/storage";
import type { LinkSigner, LogoSigner } from "../../application/ports";

export function createLinkSigner(storage: FileStorage): LinkSigner {
  return {
    upload: ({ bucket, path }, accessToken) =>
      signed(() => storage.signUpload({ bucket, path, accessToken })),
    read: ({ bucket, path }, accessToken, seconds) =>
      signedRead(() => storage.signRead({ bucket, path, accessToken, seconds })),
  };
}

/** The logo reader (B148) as the files LogoSigner port: read only, `logos` only. */
export function createLogoSigner(reader: LogoReader): LogoSigner {
  const onlyLogos = (bucket: string) => {
    if (bucket !== "logos") throw new Error("The logo reader reads the logos bucket only");
  };
  return {
    get on() {
      return reader.on;
    },
    read: ({ bucket, path }, seconds) => {
      onlyLogos(bucket);
      return signedRead(() => reader.signRead({ bucket, path, seconds }));
    },
    async bytes({ bucket, path }, signal) {
      onlyLogos(bucket);
      try {
        return ok(await reader.read({ bucket, path, signal }));
      } catch (error) {
        if (error instanceof StorageRefused && error.status === 404) return err("logo_missing");
        if (error instanceof StorageRefused || error instanceof StorageUnavailable) {
          return err("logo_unreadable");
        }
        throw error;
      }
    },
  };
}
