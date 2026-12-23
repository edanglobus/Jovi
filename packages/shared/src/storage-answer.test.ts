// Spec: agent-os/specs/2026-12-23-2335-photo-upload-try-again (B500, the shared rule).
import { describe, expect, it } from "vitest";
import { isAlreadyStored } from "./index";

const answer = (statusCode: unknown, error: unknown) =>
  JSON.stringify({ statusCode, error, message: "The resource already exists" });

describe("already stored", () => {
  it.each([
    ["HTTP 409", 409, ""],
    ["a Duplicate with `statusCode` as text", 400, answer("409", "Duplicate")],
    ["a Duplicate with `statusCode` as a number", 400, answer(409, "Duplicate")],
  ])(
    "Given %s, when the answer is read, then the file is already stored",
    (_name, status, body) => {
      const stored = isAlreadyStored(status, body);

      expect(stored).toBe(true);
    },
  );

  it.each([
    ["HTTP 400 with another `error`", 400, answer("400", "InvalidRequest")],
    ["HTTP 400 with another `error` and `statusCode` 409", 400, answer("409", "InvalidRequest")],
    ["an expired link", 400, answer("400", "InvalidJWT")],
    ["an empty body", 400, ""],
    ["a body that is not JSON", 400, "<html>Duplicate 409</html>"],
    ["a body that is JSON null", 400, "null"],
    ["a 200 whose body says Duplicate", 200, answer("409", "Duplicate")],
    ["a 403 whose body says Duplicate", 403, answer("409", "Duplicate")],
    ["a 500 whose body says Duplicate", 500, answer("409", "Duplicate")],
  ])("Given %s, when the answer is read, then it is not already stored", (_name, status, body) => {
    const stored = isAlreadyStored(status, body);

    expect(stored).toBe(false);
  });
});
