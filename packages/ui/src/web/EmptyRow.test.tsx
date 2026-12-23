// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-2100-empty-states (B559): the first row, outline rows, hour lines.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { Button, EmptyRow, HourLines, OutlineRows } from "./index";

function draw(node: React.ReactElement): HTMLElement {
  const host = document.createElement("div");
  act(() => createRoot(host).render(node));
  return host;
}

describe("EmptyRow", () => {
  it("shows a title, one line and its button, and an icon that is not read aloud", () => {
    const host = draw(
      <EmptyRow title="Your first job goes here" body="Add it when a customer calls.">
        <Button>New job</Button>
      </EmptyRow>,
    );
    expect([...host.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "Your first job goes here",
      "Add it when a customer calls.",
    ]);
    expect(host.querySelector("button")?.textContent).toBe("New job");
    expect(host.querySelector("svg")?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("shows no empty box when it has no line and no button", () => {
    const host = draw(<EmptyRow tone="done" title="Nothing needs you right now" />);
    expect(host.querySelectorAll("p")).toHaveLength(1);
    expect(host.querySelector("button")).toBeNull();
    expect(host.innerHTML).not.toContain("border-dashed");
  });
});

describe("OutlineRows and HourLines", () => {
  it("are hidden from screen readers; outline rows have no words and do not move", () => {
    const rows = draw(<OutlineRows rows={2} />);
    expect(rows.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    expect(rows.firstElementChild?.children).toHaveLength(2);
    expect(rows.textContent).toBe("");
    expect(rows.innerHTML).not.toMatch(/animate-/);

    const hours = draw(<HourLines hours={["9 AM", "12 PM"]} />);
    expect(hours.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    expect(hours.textContent).toBe("9 AM12 PM");
  });
});
