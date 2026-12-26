// A ZodError repeats record keys, unknown keys and custom texts in its message and stack. Those can
// be a person's name, which scrub() can't find, so no log line, report or saved error gets the raw
// error (B742). The limit: a record key of one lower case word looks like a field name and is kept.
import { ZodError } from "zod";

const FIELD_NAME = /^[a-z][A-Za-z0-9_]{0,39}$/;
const MAX_ISSUES = 5;
/** Causes deeper than this are dropped, so causes that point at each other can't loop. */
const MAX_DEPTH = 8;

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
 * The same error, but a ZodError in it, also as a cause or in an AggregateError, says only where and
 * what kind. An error around it keeps its own name, message and code. Never keeps the raw error:
 * trackers follow causes.
 */
export function safeError(error: unknown): unknown {
  return safeAt(error, 0);
}

function safeAt(error: unknown, depth: number): unknown {
  if (depth > MAX_DEPTH) return undefined;
  if (error instanceof ZodError) return unreadableData(error);
  if (!(error instanceof Error)) return error;
  const inner = (item: unknown) => safeAt(item, depth + 1);
  const cause = inner(error.cause);
  const errors = error instanceof AggregateError ? error.errors.map(inner) : undefined;
  const sameErrors =
    !errors || errors.every((item, n) => item === (error as AggregateError).errors[n]);
  if (cause === error.cause && sameErrors) return error;
  const copy = errors
    ? new AggregateError(errors, error.message, { cause })
    : new Error(error.message, { cause });
  copy.name = error.name;
  return Object.assign(withStackOf(error, copy), "code" in error ? { code: error.code } : {});
}
