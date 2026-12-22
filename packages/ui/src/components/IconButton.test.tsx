// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2301-get-started-card (Hide): the X of the phone card.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { IconButton } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const button = (busy?: boolean) => (
  <IconButton
    icon="x"
    look="bare"
    size={44}
    accessibilityLabel="Hide get started"
    onPress={() => undefined}
    {...(busy === undefined ? {} : { busy })}
  />
);

describe("@jovi/ui IconButton", () => {
  it("Given busy, then the button says so to a screen reader; without it, it does not", () => {
    const waiting = mount(button(true));
    const still = mount(button());

    expect(waiting.one("button").getAttribute("aria-busy")).toBe("true");
    expect(still.one("button").getAttribute("aria-busy")).not.toBe("true");
    waiting.done();
    still.done();
  });

  it("Given the bare look, then it has no box of its own: nothing behind it and no line around it", () => {
    const view = mount(button());

    const { backgroundColor, borderTopColor } = getComputedStyle(view.one("button"));

    // React Native Web writes transparent as black with no alpha.
    const nothing = "rgba(0, 0, 0, 0.00)";
    expect([backgroundColor, borderTopColor]).toEqual([nothing, nothing]);
    view.done();
  });
});
