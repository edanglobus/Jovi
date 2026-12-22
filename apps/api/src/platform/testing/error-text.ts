import type { ApiError } from "@jovi/shared";

/**
 * The text of an error answer without its request id, to check what it must not show. A random id
 * can hold a short number like 9500 by chance, so the test sends its own id (`x-request-id`).
 * Throws when the answer's id is not exactly that one, so nothing can hide in it.
 */
export async function errorTextWithoutId(response: Response, sentId: string): Promise<string> {
  const text = await response.text();
  const body = JSON.parse(text) as ApiError;
  const { requestId, ...rest } = body.error ?? {};
  if (requestId !== sentId) throw new Error(`wanted request id ${sentId} in ${text}`);
  return JSON.stringify({ ...body, error: rest });
}
