// What the screen does with the answer to Create job (F1). The API decides; this only sorts it.
import type { ApiResult } from "@jovi/shared";
import { type FieldErrors, fieldErrorsFrom } from "./form";

export type SendOutcome =
  | { kind: "created" }
  /** 409 open_job_exists: show the warning; "Create anyway" sends again with allowOpenJob. */
  | { kind: "open_job" }
  | { kind: "invalid"; fieldErrors: FieldErrors }
  /** Nothing reached the API: the draft stays and a retry message shows. */
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

export function outcomeOf(result: ApiResult<unknown>): SendOutcome {
  if (result.ok) return { kind: "created" };
  const { code, message, details } = result.error;
  switch (code) {
    case "open_job_exists":
      return { kind: "open_job" };
    case "validation_failed":
      return { kind: "invalid", fieldErrors: fieldErrorsFrom(details) };
    case "service_unavailable":
      return { kind: "offline" };
    default:
      return { kind: "failed", error: { code, message } };
  }
}
