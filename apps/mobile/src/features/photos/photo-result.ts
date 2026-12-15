// The answer of a photo step: a value, or a local error code (errors.md) the screen shows.

export type PhotoErrorCode = "photo_too_big" | "photo_unreadable" | "photo_not_saved";

export type PhotoResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: PhotoErrorCode; message: string } };

export const photoOk = <T>(value: T): PhotoResult<T> => ({ ok: true, value });

export const photoFail = <T>(code: PhotoErrorCode, message: string): PhotoResult<T> => ({
  ok: false,
  error: { code, message },
});
