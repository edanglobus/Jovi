// What every route with a signed Storage link shares: the caller's own token to sign with, and
// the answer when Storage did not sign.
import type { Context } from "hono";
import { AppError, notFound } from "../errors";
import type { AppEnv } from "./context";
import type { Caller } from "./token";

/** Step and status only, never a url, path or token, so it is safe to log. */
export interface StorageLinkFailure {
  reason: "refused" | "unavailable";
  step: string;
  status: number | undefined;
}

class StorageSignFailed extends Error {
  override readonly name = "StorageSignFailed";
  constructor({ reason, step, status }: StorageLinkFailure) {
    super(`Storage ${step} ${reason}${status === undefined ? "" : ` (${status})`}`);
  }
}

/**
 * Refused answers 404 like a file we can't find, but a wrong key would refuse every link, so it
 * is logged. Down answers 503; the cause keeps the step and status for the error log.
 */
export function storageLinkError(c: Context<AppEnv>, failure: StorageLinkFailure): AppError {
  if (failure.reason === "refused") {
    c.get("logger").warn("storage refused a link", { step: failure.step, status: failure.status });
    return notFound("not_found", "Not found");
  }
  return new AppError({
    kind: "unavailable",
    code: "storage_unavailable",
    message: "Files could not be reached. Try again in a moment",
    cause: new StorageSignFailed(failure),
  });
}

/** The auth middleware always sets it; without it no link can be signed as the caller. */
export function accessTokenOf(caller: Caller): string {
  if (!caller.accessToken) {
    throw new AppError({
      kind: "internal",
      code: "internal_error",
      message: "Something went wrong",
      cause: new Error("The caller has no access token to sign Storage links with"),
    });
  }
  return caller.accessToken;
}
