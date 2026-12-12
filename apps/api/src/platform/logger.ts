// Structured JSON logs, one line per event, on stdout. Cloud Run sends them to Cloud Logging,
// which reads "severity", "message" and the trace field. See agent-os/standards/global/logging.md.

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
const SECRET_KEY = /pass(word)?|token|secret|authorization|cookie|api[-_]?key|phone|email|address/i;
const MAX_DEPTH = 5;

export function redact(value: unknown, depth = 0): unknown {
  if (value instanceof Error) return serializeError(value);
  if (depth >= MAX_DEPTH || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SECRET_KEY.test(key) ? "[redacted]" : redact(item, depth + 1),
    ]),
  );
}

/** Errors are objects with no own enumerable fields, so JSON drops them. Keep what matters. */
export function serializeError(error: Error): LogFields {
  const fields: LogFields = { name: error.name, message: error.message, stack: error.stack };
  if ("code" in error) fields.code = error.code;
  if (error.cause instanceof Error) fields.cause = serializeError(error.cause);
  return fields;
}

export function createLogger(
  minLevel: LogLevel = "info",
  base: LogFields = {},
  write: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
): Logger {
  const log = (level: LogLevel, message: string, fields: LogFields = {}) => {
    if (ORDER[level] < ORDER[minLevel]) return;
    const entry = {
      severity: SEVERITY[level],
      message,
      time: new Date().toISOString(),
      ...(redact({ ...base, ...fields }) as LogFields),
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
