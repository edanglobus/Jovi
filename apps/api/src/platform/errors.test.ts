import { describe, expect, it } from "vitest";
import {
  AppError,
  bodyTooLarge,
  forbidden,
  notFound,
  unauthorized,
  validationFailed,
} from "./errors";

describe("AppError", () => {
  it("sets the HTTP status from its kind", () => {
    expect(notFound("job_not_found", "No job").status).toBe(404);
    expect(forbidden("not_your_job", "Not yours").status).toBe(403);
    expect(unauthorized().status).toBe(401);
    expect(validationFailed([{ path: "a", message: "b" }]).status).toBe(400);
  });

  it("Given the error kinds, when too_large is thrown, then the status is 413 and it is an expected (4xx) error", () => {
    const error = bodyTooLarge();
    expect(error.status).toBe(413);
    expect(error.code).toBe("body_too_large");
    expect(error.isExpected).toBe(true);
  });

  it("treats 5xx as unexpected and keeps the cause", () => {
    const cause = new Error("timeout");
    const error = new AppError({ kind: "unavailable", code: "sms_down", message: "x", cause });

    expect(error.isExpected).toBe(false);
    expect(error.cause).toBe(cause);
  });

  it("given reported and a cause together, when the AppError is made, then it throws (a reported error has no vendor cause to log)", () => {
    expect(
      () =>
        new AppError({
          kind: "unavailable",
          code: "sms_unavailable",
          message: "x",
          reported: true,
          cause: new Error("vendor text"),
        }),
    ).toThrow(/reported/);
  });
});
