import type { ApiError } from "../errors";
import type { Translator } from "./translator";

/** Key of the text shown when the app knows neither the code nor a message. */
export const GENERAL_ERROR_KEY = "errors.general";

/**
 * Words for a failed API call: the app's text for the code (`errors.<code>`), else the API's
 * English message, else the general error text (errors.md).
 */
export function errorText<K extends string>(
  t: Translator<K | typeof GENERAL_ERROR_KEY>,
  error: Pick<ApiError["error"], "code" | "message">,
): string {
  const key = `errors.${error.code}`;
  if (t.has(key)) return t(key);
  return error.message || t(GENERAL_ERROR_KEY);
}
