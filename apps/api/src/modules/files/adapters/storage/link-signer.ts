// The storage integration as the files LinkSigner port: Storage errors become results with
// their step and status, so the application never sees a vendor error and the route can log it.
import {
  type FileStorage,
  type LogoReader,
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

/** The logo reader (B148) as the files LogoSigner port: read links only, `logos` only. */
export function createLogoSigner(reader: LogoReader): LogoSigner {
  return {
    on: reader.on,
    read: ({ bucket, path }, seconds) => {
      if (bucket !== "logos") throw new Error("The logo reader signs the logos bucket only");
      return signedRead(() => reader.signRead({ bucket, path, seconds }));
    },
  };
}
