// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2301-get-started-card (The card): how far a checklist is.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { ProgressBar } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui ProgressBar", () => {
  it("Given 2 steps of 5 done, then the progress bar is at 2 of 5, named by its label, and shows no text of its own", () => {
    const view = mount(<ProgressBar label="Get started" value={2} max={5} />);

    const bar = view.one("progressbar");

    expect(bar.getAttribute("aria-label")).toBe("Get started");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("5");
    expect(view.host.textContent).toBe("");
    view.done();
  });

  it("Given 2 of 5, then the filled part is 40% wide", () => {
    const view = mount(<ProgressBar label="Get started" value={2} max={5} />);

    const widths = [...view.host.querySelectorAll<HTMLElement>("[style]")].map(
      (one) => one.style.width,
    );

    expect(widths).toContain("40%");
    view.done();
  });
});
