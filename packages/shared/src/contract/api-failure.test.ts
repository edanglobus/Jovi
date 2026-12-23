// The shared door's api failure, used by web pages and plain .ts queries (B279).
import { describe, expect, it } from "vitest";
import { ApiFailure, codeOf, isGoneCode, valueOrThrow } from "../index";

describe("shared api failure", () => {
  it("Given an ok result, when valueOrThrow reads it, then its value comes back", () => {
    const result = { ok: true as const, value: 3 };

    const value = valueOrThrow(result);

    expect(value).toBe(3);
  });

  it("Given a failed result, when valueOrThrow reads it, then it throws an ApiFailure whose code and message are the error code", () => {
    const result = { ok: false as const, error: { code: "not_found", message: "gone" } };

    let thrown: unknown;
    try {
      valueOrThrow(result);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiFailure);
    expect((thrown as ApiFailure).code).toBe("not_found");
    expect((thrown as ApiFailure).message).toBe("not_found");
  });

  it("Given an ApiFailure, when codeOf reads it, then its code comes back; given any other error, then null", () => {
    const failure = new ApiFailure("forbidden");
    const other = new Error("other");

    const code = codeOf(failure);
    const otherCode = codeOf(other);

    expect(code).toBe("forbidden");
    expect(otherCode).toBeNull();
  });

  it("Given a code, when isGoneCode reads it, then only not_found, permission_denied and no_business are gone", () => {
    const codes = ["not_found", "permission_denied", "no_business", "internal_error", null];

    const gone = codes.map(isGoneCode);

    expect(gone).toEqual([true, true, true, false, false]);
  });
});
