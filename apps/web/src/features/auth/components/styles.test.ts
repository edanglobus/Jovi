// Spec: agent-os/specs/2026-12-22-2320-softer-blue-buttons.
import { describe, expect, it } from "vitest";
import { authStyles } from "./styles";

describe("authStyles", () => {
  it("Given the setup pages' button, when it renders, then it uses the soft blue fill and its deep blue text", () => {
    expect(authStyles.button).toMatchObject({
      background: "var(--color-accent-fill)",
      color: "var(--color-accent-fill-ink)",
    });
  });
});
