// A failed API call as a thrown error, because TanStack Query reads failures from throws.
import type { ApiResult } from "@jovi/shared";

export class ApiFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** The answer's value, or throws ApiFailure with the error code. */
export function valueOrThrow<T>(result: ApiResult<T>): T {
  if (!result.ok) throw new ApiFailure(result.error.code);
  return result.value;
}

/** service_unavailable means nothing reached the API: the phone is offline or the API is down. */
export const isOffline = (error: unknown) =>
  error instanceof ApiFailure && error.code === "service_unavailable";
