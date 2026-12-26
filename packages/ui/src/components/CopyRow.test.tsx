// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B772)
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { CopyRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui CopyRow", () => {
  it("Given a CopyRow, then the whole row is one button that says what it copies, and Copied once it did", () => {
    const onPress = vi.fn();
    const row = (done: string | null) =>
      mount(
        <CopyRow
          icon="phone"
          label="Phone"
          value="512-201-4410"
          spoken="Copy the phone number"
          onPress={onPress}
          done={done}
        />,
      );
    const view = row(null);
    const button = view.host.querySelector<HTMLElement>('[role="button"], button');

    button?.click();

    expect(button?.getAttribute("aria-label")).toBe("Copy the phone number, 512-201-4410");
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(view.host.textContent).not.toContain("Copied");
    view.done();
    const copied = row("Copied");
    expect(copied.host.textContent).toContain("Copied");
    copied.done();
  });
});
