// Spec: agent-os/specs/2026-12-14-2320-web-dom-tests (Test env).
import { describe, expect, it } from "vitest";

describe("Test env", () => {
  it("Given a web test file named *.dom.test.tsx, when the web tests run, then it runs with a browser-like document (happy-dom)", () => {
    const made = typeof document === "undefined" ? undefined : document.createElement("div");

    expect(made).toBeDefined();
    expect(made?.tagName).toBe("DIV");
    expect(typeof window).toBe("object");
  });
});
