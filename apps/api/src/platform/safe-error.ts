// A ZodError repeats record keys, unknown keys and custom texts in its message and stack. Those can
// be a person's name, which scrub() can't find, so no log line or report gets the raw error (B742).
import { ZodError } from "zod";

const FIELD_NAME = /^[a-z][A-Za-z0-9_]{0,39}$/;
const MAX_ISSUES = 5;

/** A part that doesn't look like a field name may be data (a record key): `*`. */
const safePart = (part: PropertyKey) =>
  typeof part === "number" || (typeof part === "string" && FIELD_NAME.test(part))
    ? String(part)
    : "*";

/** Where and what kind only: `unreadable data at job.fields.0.value (invalid_type)`. */
function unreadableData(error: ZodError): Error {
  const places = error.issues
    .slice(0, MAX_ISSUES)
    .map(({ path, code }) => `${path.map(safePart).join(".") || "(root)"} (${code})`);
  return withStackOf(error, new Error(`unreadable data at ${places.join(", ")}`));
}

/** Only the `at ...` lines: they name the file that failed, the rest repeats the message. */
function withStackOf(from: Error, to: Error): Error {
  const lines = (from.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line));
  to.stack = [`${to.name}: ${to.message}`, ...lines].join("\n");
  return to;
}

/**
 * The same error, but a ZodError in it, also as a cause, says only where and what kind. An error
 * around it keeps its own name, message and code. Never keeps the raw error: trackers follow causes.
 */
export function safeError(error: unknown): unknown {
  if (error instanceof ZodError) return unreadableData(error);
  if (!(error instanceof Error)) return error;
  const cause = safeError(error.cause);
  if (cause === error.cause) return error;
  const copy = new Error(error.message, { cause });
  copy.name = error.name;
  return Object.assign(withStackOf(error, copy), "code" in error ? { code: error.code } : {});
}
