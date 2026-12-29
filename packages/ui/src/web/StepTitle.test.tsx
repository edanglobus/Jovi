// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "The whole window on the web" (B952).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { PaidMark, StepCell, StepTitle } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function show(node: React.ReactElement) {
  const host = document.createElement("div");
  act(() => createRoot(host).render(node));
  return host;
}

describe("StepTitle", () => {
  it("Given `fold`, then the title is a button that says if its rows show, and the count stays", () => {
    const onToggle = vi.fn();
    const host = show(
      <StepTitle color="accepted" end="3 jobs" fold={{ isOpen: false, onToggle }}>
        Accepted
      </StepTitle>,
    );

    const button = host.querySelector("h2 button");
    act(() => (button as HTMLButtonElement).click());

    expect(button?.textContent).toBe("Accepted");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    expect(host.textContent).toContain("3 jobs");
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("Given no `fold`, then there is no button", () => {
    expect(show(<StepTitle>Tomorrow</StepTitle>).querySelector("button")).toBeNull();
  });
});

describe("PaidMark", () => {
  it("Given how a job was paid, then it is words with no fill, so it is not taken for a step", () => {
    const paid = show(<PaidMark color="done">Paid, cash</PaidMark>);
    const open = show(<PaidMark color="late">Not paid</PaidMark>);
    const step = show(<StepCell color="done">Done</StepCell>);

    expect(paid.innerHTML).not.toContain("bg-step");
    expect(open.innerHTML).not.toContain("bg-step");
    expect(step.innerHTML).toContain("bg-step-done");
  });
});
