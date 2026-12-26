// Structured JSON logs, one line per event, on stdout. Cloud Run sends them to Cloud Logging,
// which reads "severity", "message" and the trace field. See agent-os/standards/global/logging.md.

import { safeError } from "./safe-error";

export type LogLevel = "debug" | "info" | "warn" | "error" | "fatal";
export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
  fatal(message: string, fields?: LogFields): void;
  /** Returns a logger that adds these fields to every line (requestId, businessId...). */
  child(fields: LogFields): Logger;
}

const ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3, fatal: 4 };
const SEVERITY: Record<LogLevel, string> = {
  debug: "DEBUG",
  info: "INFO",
  warn: "WARNING",
  error: "ERROR",
  fatal: "CRITICAL",
};

// Personal data and secrets never reach the logs, whatever the caller passes.
const SECRET_KEY =
  /pass(word)?|token|secret|authorization|cookie|key|dsn|database_?url|connection_?string|otp|jwt|credential|session|phone|email|address/i;
const MAX_DEPTH = 5;

// Error messages often repeat user input (Postgres does). Scrub the usual suspects.
const SECRET_TEXT: [RegExp, string][] = [
  [/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[email]"],
  [/\+?\d[\d\s().-]{8,}\d/g, "[phone]"],
  [/((?:pass(?:word)?|token|secret|key)\s*[=:]\s*)\S+/gi, "$1[redacted]"],
  [/(\w+:\/\/)[^/\s:@]+:[^/\s@]+@/g, "$1[redacted]@"],
];

export function scrub(text: string): string {
  return SECRET_TEXT.reduce(
    (out, [pattern, replacement]) => out.replace(pattern, replacement),
    text,
  );
}

export function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return serializeError(value);
  if (value instanceof Date) return value.toISOString();
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[truncated]";
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (Object.getPrototypeOf(value) !== Object.prototype) return String(value);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SECRET_KEY.test(key) ? "[redacted]" : redact(item, depth + 1),
    ]),
  );
}

/** Errors are objects with no own enumerable fields, so JSON drops them. Keep what matters. */
export function serializeError(thrown: Error): LogFields {
  const error = safeError(thrown) as Error;
  const fields: LogFields = {
    name: error.name,
    message: scrub(error.message),
    stack: error.stack ? scrub(error.stack) : undefined,
  };
  if ("code" in error) fields.code = error.code;
  if (error.cause instanceof Error) fields.cause = serializeError(error.cause);
  return fields;
}

/** The database's `last_error` keeps this much. */
const MAX_SAVED_CHARS = 500;

/**
 * What the outbox and the queue save of an error: its class and message, never a payload value.
 * Scrubbed before the cut, so a cut never splits a phone number.
 */
export function errorText(thrown: unknown): string {
  const error = safeError(thrown);
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return scrub(text).slice(0, MAX_SAVED_CHARS);
}

export function createLogger(
  minLevel: LogLevel = "info",
  base: LogFields = {},
  write: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
): Logger {
  const log = (level: LogLevel, message: string, fields: LogFields = {}) => {
    if (ORDER[level] < ORDER[minLevel]) return;
    // Fields first, so a caller can never overwrite severity, message or time.
    const entry = {
      ...(redact({ ...base, ...fields }) as LogFields),
      severity: SEVERITY[level],
      message,
      time: new Date().toISOString(),
    };
    write(JSON.stringify(entry));
  };
  return {
    debug: (message, fields) => log("debug", message, fields),
    info: (message, fields) => log("info", message, fields),
    warn: (message, fields) => log("warn", message, fields),
    error: (message, fields) => log("error", message, fields),
    fatal: (message, fields) => log("fatal", message, fields),
    child: (fields) => createLogger(minLevel, { ...base, ...fields }, write),
  };
}
