// API results for TanStack Query: a failure throws its error code, because queries read
// failures from throws. Apart from api.ts so tests can fake getApi and keep these.
import type { ApiResult } from "@jovi/shared";

export class ApiFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function valueOrThrow<T>(result: ApiResult<T>): T {
  if (!result.ok) throw new ApiFailure(result.error.code);
  return result.value;
}

/** The error code of a failed query, or null for anything else. */
export const codeOf = (error: unknown): string | null =>
  error instanceof ApiFailure ? error.code : null;
