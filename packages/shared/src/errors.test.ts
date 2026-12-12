import { describe, expect, it } from "vitest";
import { err, ok, parseApiError } from "./errors";

describe("Result helpers", () => {
  it("wraps a value as ok and a code as an error", () => {
    expect(ok(5)).toEqual({ ok: true, value: 5 });
    expect(err("job_already_closed")).toEqual({ ok: false, error: "job_already_closed" });
  });
});

describe("parseApiError", () => {
  it("reads the standard error body", () => {
    const body = { error: { code: "not_found", message: "Job not found", requestId: "r1" } };

    expect(parseApiError(body)).toEqual(body.error);
  });

  it("turns an unknown body into internal_error instead of crashing", () => {
    expect(parseApiError("<html>502</html>")).toEqual({
      code: "internal_error",
      message: "Something went wrong",
    });
  });
});
