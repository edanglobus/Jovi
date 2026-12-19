// Spec: agent-os/specs/2026-12-14-2320-web-dom-tests (Test env).
import { describe, expect, it } from "vitest";

describe("Test env", () => {
  it("Given any other web test file, when the web tests run, then it runs in node with no document", () => {
    const seen = typeof document;

    expect(seen).toBe("undefined");
  });
});
