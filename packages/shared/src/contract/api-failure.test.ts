// The shared door's api failure, used by web pages and plain .ts queries (B279).
import { describe, expect, it } from "vitest";
import {
  ApiFailure,
  codeOf,
  isGoneCode,
  isRefused,
  orRefused,
  pagesOrRefused,
  valueOrThrow,
} from "../index";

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

  // Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352)
  it("Given a read, when it is refused, then the refusal is its answer; any other failure stays an error", async () => {
    const failing = (code: string) => () => Promise.reject(new ApiFailure(code));

    const value = await orRefused(async () => ({ name: "Sarah" }));
    const refused = await orRefused(failing("permission_denied"));

    expect([value, refused]).toEqual([{ name: "Sarah" }, { refused: "permission_denied" }]);
    expect([value, refused, undefined].map(isRefused)).toEqual([false, true, false]);
    await expect(orRefused(failing("service_unavailable"))).rejects.toBeInstanceOf(ApiFailure);
  });

  // Spec: agent-os/specs/2026-12-26-1510-phone-money-refused (B731)
  it("Given pages, when pagesOrRefused reads them, then one refused page refuses them all", () => {
    const first = { items: ["Sarah"] };
    const refused = { refused: "not_found" };

    const answers = [undefined, [], [first], [first, refused]].map((pages) =>
      pagesOrRefused(pages),
    );

    expect(answers).toEqual([undefined, [], [first], refused]);
  });
});
