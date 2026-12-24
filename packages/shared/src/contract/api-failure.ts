// A failed API call as a thrown error, because TanStack Query reads failures from throws.
// Shared so a plain .ts query in any feature can use it without the app's API client.
import type { ApiResult } from "./client";

export class ApiFailure extends Error {
  /** Logs show only an error's name, and a small build shortens class names. */
  override readonly name = "ApiFailure";

  constructor(readonly code: string) {
    super(code);
  }
}

/** The answer's value, or throws ApiFailure with the error code. */
export function valueOrThrow<T>(result: ApiResult<T>): T {
  if (!result.ok) throw new ApiFailure(result.error.code);
  return result.value;
}

/** The error code of a failed query, or null for anything else. */
export const codeOf = (error: unknown): string | null =>
  error instanceof ApiFailure ? error.code : null;

/**
 * The API says this person has no such record: it is gone, or their access is (disabled, removed,
 * the permission taken away). no_business: removed from their only one, with a newer token.
 */
export const isGoneCode = (code: string | null): boolean =>
  code === "not_found" || code === "permission_denied" || code === "no_business";
