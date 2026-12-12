import { describe, expect, it } from "vitest";
import { AppError, forbidden, notFound, unauthorized, validationFailed } from "./errors";

describe("AppError", () => {
  it("sets the HTTP status from its kind", () => {
    expect(notFound("job_not_found", "No job").status).toBe(404);
    expect(forbidden("not_your_job", "Not yours").status).toBe(403);
    expect(unauthorized().status).toBe(401);
    expect(validationFailed([{ path: "a", message: "b" }]).status).toBe(400);
  });

  it("treats 5xx as unexpected and keeps the cause", () => {
    const cause = new Error("timeout");
    const error = new AppError({ kind: "unavailable", code: "sms_down", message: "x", cause });

    expect(error.isExpected).toBe(false);
    expect(error.cause).toBe(cause);
  });
});
