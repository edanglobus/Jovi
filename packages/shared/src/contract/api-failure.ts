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

/**
 * A read's answer when the access is gone, or the business is. An answer, not an error: a query keeps
 * its last answer through errors, and nothing that was read may come back.
 */
export interface Refused {
  refused: string;
}

export const refusedOf = (answer: ApiResult<unknown>): Refused | null =>
  !answer.ok && (answer.status === 403 || answer.status === 404)
    ? { refused: answer.error.code }
    : null;

export const isRefused = (data: unknown): data is Refused =>
  typeof data === "object" && data !== null && "refused" in data;

/** What the read may show; undefined: no answer yet, or a refusal. */
export const unlessRefused = <T>(data: T | Refused | undefined): T | undefined =>
  isRefused(data) ? undefined : data;

/**
 * A read whose refusal is an answer, not an error: TanStack Query keeps the last good data under an
 * error, so names and addresses would come back when the next read gets no answer.
 */
export async function orRefused<T>(read: () => Promise<T>): Promise<T | Refused> {
  try {
    return await read();
  } catch (error) {
    const code = codeOf(error);
    if (code !== null && isGoneCode(code)) return { refused: code };
    throw error;
  }
}

/** Pages read one by one, as one answer: one refused page refuses them all. */
export function pagesOrRefused<T extends object>(
  pages: readonly (T | Refused)[] | undefined,
): T[] | Refused | undefined {
  const allowed: T[] = [];
  for (const page of pages ?? []) {
    if (isRefused(page)) return page;
    allowed.push(page);
  }
  return pages && allowed;
}
