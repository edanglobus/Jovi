// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345, Shared parts). The hit area is read from
// the x's size classes (`size-6`, `h-6 w-6`, `min-h-6 min-w-6`, `size-[24px]`): happy-dom has no layout.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FilterChips } from "./index";

/** The px of the first class that sets this side. */
function sideOf(node: Element, side: "h" | "w"): number {
  for (const name of node.classList) {
    const found = new RegExp(`^(?:size|(?:min-)?${side})-(?:(\\d+)|\\[(\\d+)px\\])$`).exec(name);
    if (found) return found[1] ? Number(found[1]) * 4 : Number(found[2]);
  }
  return 0;
}

describe("@jovi/ui/web FilterChips", () => {
  it("Given `FilterChips`, then the note, chips and clear button show in that order; each x is a button with its `removeLabel` and a hit area of 24 px or more; with no `clear` there is no button", () => {
    const removed = vi.fn();
    const onClear = vi.fn();
    const chips = ["Last 7 days", "Dani"].map((label) => ({
      id: label,
      label,
      removeLabel: `Remove ${label}`,
      onRemove: () => removed(label),
    }));
    const note = "Showing 8 of 128 jobs";
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() =>
      root.render(
        <FilterChips note={note} chips={chips} clear={{ label: "Clear all", onClear }} />,
      ),
    );
    const text = host.textContent ?? "";
    const buttons = [...host.querySelectorAll("button")];
    const crosses = buttons.slice(0, 2);
    act(() => buttons[1]?.click());
    act(() => buttons[2]?.click());

    act(() => root.render(<FilterChips note={note} chips={[]} />));

    const order = [note, "Last 7 days", "Dani", "Clear all"].map((part) => text.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(crosses.map((one) => one.getAttribute("aria-label"))).toEqual([
      "Remove Last 7 days",
      "Remove Dani",
    ]);
    for (const cross of crosses) {
      expect(sideOf(cross, "h")).toBeGreaterThanOrEqual(24);
      expect(sideOf(cross, "w")).toBeGreaterThanOrEqual(24);
    }
    expect(buttons[2]?.textContent).toBe("Clear all");
    expect(removed.mock.calls).toEqual([["Dani"]]);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain(note);
    expect(host.querySelector("button")).toBeNull();
    act(() => root.unmount());
    host.remove();
  });

  it("Given no note, no chip and nothing to clear, then it draws nothing", () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<FilterChips chips={[]} />));

    expect(host.childElementCount).toBe(0);
    act(() => root.unmount());
  });

  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 15
  it("Given a chosen filter, then its chip has the blue line, fill and words", () => {
    const chip = { id: "dani", label: "Dani", removeLabel: "Remove Dani", onRemove: vi.fn() };
    const out = renderToStaticMarkup(<FilterChips note="2 jobs" chips={[chip]} />);

    for (const name of ["border-border-brand", "bg-status-info-bg", "text-text-link"]) {
      expect(out).toContain(name);
    }
  });
});
