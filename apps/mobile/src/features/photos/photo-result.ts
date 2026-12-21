// The answer of a photo step: a value, or a local error code (errors.md) the screen shows. Each
// code has words in i18n/en.ts as `errors.<code>`.

export const photoErrorCodes = [
  "photo_too_big",
  "photo_unreadable",
  "photo_not_saved",
  // A build without the shrinker: a raw photo is never sent.
  "photo_needs_update",
  // Camera or photo access refused (B67): the close still works without a photo.
  "photo_no_permission",
] as const;
export type PhotoErrorCode = (typeof photoErrorCodes)[number];

export type PhotoResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: PhotoErrorCode; message: string } };

export const photoOk = <T>(value: T): PhotoResult<T> => ({ ok: true, value });

export const photoFail = <T>(code: PhotoErrorCode, message: string): PhotoResult<T> => ({
  ok: false,
  error: { code, message },
});
