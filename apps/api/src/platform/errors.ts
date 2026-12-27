// Errors the API throws on purpose. Each has a kind (sets the HTTP status) and a code
// (tells the app what happened). See agent-os/standards/global/errors.md.

export type ErrorKind =
  | "validation"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "too_large"
  | "unprocessable"
  | "rate_limited"
  | "unavailable"
  | "internal";

export const HTTP_STATUS: Record<
  ErrorKind,
  400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 503 | 500
> = {
  validation: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  unprocessable: 422,
  rate_limited: 429,
  unavailable: 503,
  internal: 500,
};

export interface ErrorDetail {
  path: string;
  message: string;
}

interface AppErrorInput {
  kind: ErrorKind;
  code: string;
  message: string;
  details?: ErrorDetail[];
  cause?: unknown;
  /** Which limit refused the call, for the log line only (never a phone, IP or code). */
  limit?: string;
  /** A 5xx already logged and reported where it happened: the handler writes one warn line and
   * answers it. Never with a cause: a cause is what the handler must log (errors.md). */
  reported?: boolean;
  /** Whole seconds the caller should wait: the handler sends it as `Retry-After` (B223). */
  retryAfterSeconds?: number;
  /** A 5xx whose message is a fixed text that tells the person what to do ("try again"):
   * the answer shows it instead of the hidden "Something went wrong" (B132). */
  showMessage?: boolean;
}

export class AppError extends Error {
  override readonly name = "AppError";
  readonly kind: ErrorKind;
  readonly code: string;
  readonly details: ErrorDetail[] | undefined;
  readonly limit: string | undefined;
  readonly reported: boolean;
  readonly retryAfterSeconds: number | undefined;
  readonly showMessage: boolean;

  constructor({
    kind,
    code,
    message,
    details,
    cause,
    limit,
    reported,
    retryAfterSeconds,
    showMessage,
  }: AppErrorInput) {
    if (reported && cause !== undefined) {
      throw new Error("AppError: reported cannot have a cause, so the cause is not lost unlogged");
    }
    super(message, { cause });
    this.kind = kind;
    this.code = code;
    this.details = details;
    this.limit = limit;
    this.reported = reported ?? false;
    this.retryAfterSeconds = retryAfterSeconds;
    this.showMessage = showMessage ?? false;
  }

  get status() {
    return HTTP_STATUS[this.kind];
  }

  /** 4xx errors are the caller's fault and safe to show. 5xx messages stay hidden. */
  get isExpected() {
    return this.status < 500;
  }
}

/** Short helpers so call sites read like sentences: throw notFound("job_not_found", "...") */
export const notFound = (code: string, message: string, cause?: unknown) =>
  new AppError({ kind: "not_found", code, message, cause });
export const forbidden = (code: string, message: string) =>
  new AppError({ kind: "forbidden", code, message });
/** One answer for "you may not": the API's own check and the database's live check (42501). */
export const permissionDenied = (cause?: unknown) =>
  new AppError({
    kind: "forbidden",
    code: "permission_denied",
    message: "You can't do this",
    cause,
  });
export const conflict = (code: string, message: string) =>
  new AppError({ kind: "conflict", code, message });
/** Too many tries in a window (platform/rate-limit.ts). `limit` names it in the log only;
 * `retryAfterSeconds` becomes the `Retry-After` header. */
export const rateLimited = (limit?: string, retryAfterSeconds?: number) =>
  new AppError({
    kind: "rate_limited",
    code: "rate_limited",
    message: "Too many tries. Try again in a few minutes",
    ...(limit ? { limit } : {}),
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  });
/** The request body is over the limit (platform/http/body-limit.ts). */
export const bodyTooLarge = () =>
  new AppError({ kind: "too_large", code: "body_too_large", message: "The request is too large" });
export const unauthorized = (message = "Sign in again") =>
  new AppError({ kind: "unauthorized", code: "unauthorized", message });
export const validationFailed = (details: ErrorDetail[]) =>
  new AppError({
    kind: "validation",
    code: "validation_failed",
    message: "Check the fields",
    details,
  });

/** A short reason for the log: an error code, never the message (it may hold personal data). */
export const failureReason = (error: unknown): string => {
  if (error instanceof AppError) {
    // `internal_error` alone says nothing: the cause has the driver's code.
    return error.code === "internal_error" && error.cause ? failureReason(error.cause) : error.code;
  }
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^\w{1,40}$/.test(code) ? code : "unknown";
};
