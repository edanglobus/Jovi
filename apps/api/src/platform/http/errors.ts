import type { ApiError } from "@jovi/shared";
import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { routePath } from "hono/route";
import { ZodError } from "zod";
import { AppError } from "../errors";
import { serializeError } from "../logger";
import type { ErrorReporter } from "../monitoring";
import type { AppEnv } from "./context";

/** Turns any thrown value into an AppError. Unknown errors become a hidden 500. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError({
      kind: "validation",
      code: "validation_failed",
      message: "Check the fields",
      details: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return new AppError({
    kind: "internal",
    code: "internal_error",
    message: "Something went wrong",
    cause: error,
  });
}

function toBody(error: AppError, requestId: string): ApiError {
  return {
    error: {
      code: error.code,
      message: error.isExpected || error.showMessage ? error.message : "Something went wrong",
      requestId,
      ...(error.isExpected && error.details ? { details: error.details } : {}),
    },
  };
}

/** A Postgres SQLSTATE (`42501`) or a Node or driver code (`ECONNRESET`). */
const CODE_SHAPE = /^(?:[0-9A-Z]{5}|[A-Z][A-Z0-9_]{0,39})$/;

/**
 * Code only: a cause's message may hold database words or personal data. So may its `code`, so one
 * that doesn't look like a code is left out (B395).
 */
const causeCode = (cause: unknown) =>
  cause instanceof Error &&
  "code" in cause &&
  typeof cause.code === "string" &&
  CODE_SHAPE.test(cause.code)
    ? { causeCode: cause.code }
    : {};

/** One place where errors become HTTP responses, logs and error-tracker events. */
export function createErrorHandler(reporter: ErrorReporter): ErrorHandler<AppEnv> {
  return (thrown, c: Context<AppEnv>) => {
    const error = toAppError(thrown);
    const requestId = c.get("requestId");
    const logger = c.get("logger");
    const route = routePath(c, -1);

    if (error.isExpected) {
      logger.warn("expected error", {
        code: error.code,
        route,
        ...(error.limit ? { limit: error.limit } : {}),
        ...causeCode(error.cause),
      });
    } else if (error.reported) {
      // Logged as an error where it happened; one constant line here so every 5xx leaves a trace.
      logger.warn("reported error", { code: error.code, route });
      c.set("errorReported", true);
    } else {
      const original = error.cause instanceof Error ? error.cause : error;
      logger.error("unexpected error", {
        code: error.code,
        route,
        error: serializeError(original),
      });
      reporter.capture(error.cause ?? error, { requestId, route });
    }

    if (error.retryAfterSeconds !== undefined) {
      c.header("Retry-After", String(error.retryAfterSeconds));
    }
    return c.json(toBody(error, requestId), error.status);
  };
}

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json(
    { error: { code: "not_found", message: "No such route", requestId: c.get("requestId") } },
    404,
  );
