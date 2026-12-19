// Every page's API calls throw their error code for TanStack Query (B100, B104).
import { describe, expect, it } from "vitest";
import { ApiFailure, codeOf, valueOrThrow } from "./api-failure";

describe("api failure", () => {
  it("Given an ok result, when it is read, then its value comes back", () => {
    expect(valueOrThrow({ ok: true, value: 3 })).toBe(3);
  });

  it("Given a failed result, when it is read, then it throws its error code", () => {
    let thrown: unknown;
    try {
      valueOrThrow({ ok: false, error: { code: "not_found", message: "gone" } });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiFailure);
    expect(codeOf(thrown)).toBe("not_found");
    expect(codeOf(new Error("other"))).toBeNull();
  });
});
