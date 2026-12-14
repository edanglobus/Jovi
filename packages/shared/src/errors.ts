import { z } from "zod";

/** Error codes every API route may return. Modules add their own, like "job_already_closed". */
export const commonErrorCodes = [
  "validation_failed",
  "unauthorized",
  "forbidden",
  "not_found",
  "conflict",
  "rate_limited",
  "service_unavailable",
  "internal_error",
] as const;

export type CommonErrorCode = (typeof commonErrorCodes)[number];

/** The one error shape the API returns. The app parses every failed response with it. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** One bad field: its path in the request body and what is wrong. */
export interface FieldProblem {
  path: string;
  message: string;
}

/** Expected failures are values, not throws. Use for business rules ("job already closed"). */
export type Result<T, E extends string = string> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E extends string>(error: E): Result<never, E> => ({ ok: false, error });

/** Reads an API error body. Anything unexpected becomes "internal_error" so the UI never crashes. */
export function parseApiError(body: unknown): ApiError["error"] {
  const parsed = apiErrorSchema.safeParse(body);
  if (parsed.success) return parsed.data.error;
  return { code: "internal_error", message: "Something went wrong" };
}
