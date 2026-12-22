// @vitest-environment happy-dom
// B343: the web Menu (Base UI): trigger, items, select. Keys run in a real browser
// (visual/keys.spec.ts).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Menu, type MenuItem } from "./index";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    trigger: () => host.querySelector<HTMLElement>('button[aria-label="Job actions"]'),
    items: () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')],
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

function itemsWith(spies: { open: () => void; cancel: () => void; locked: () => void }) {
  return [
    { label: "Open job", onSelect: spies.open },
    { label: "Cancel job", onSelect: spies.cancel, destructive: true },
    { label: "Refund", onSelect: spies.locked, disabled: true },
  ] satisfies MenuItem[];
}

describe("@jovi/ui/web Menu", () => {
  it('Given label="Job actions" and items, then a button named "Job actions" with aria-haspopup="menu" shows the more icon, and a click opens a role="menu" with one role="menuitem" per item', () => {
    const spies = { open: vi.fn(), cancel: vi.fn(), locked: vi.fn() };
    const view = mount(<Menu label="Job actions" items={itemsWith(spies)} />);
    const trigger = view.trigger();
    expect(trigger?.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger?.innerHTML).toContain("lucide-ellipsis");
    expect(document.querySelector('[role="menu"]')).toBeNull();
    act(() => trigger?.click());
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    expect(view.items().map((item) => item.textContent)).toEqual([
      "Open job",
      "Cancel job",
      "Refund",
    ]);
    view.done();
  });

  it("Given a click on an item, then its onSelect is called and the menu closes; a destructive item uses text-status-danger, a disabled item is not called", () => {
    const spies = { open: vi.fn(), cancel: vi.fn(), locked: vi.fn() };
    const view = mount(<Menu label="Job actions" items={itemsWith(spies)} />);
    act(() => view.trigger()?.click());
    const [open, cancel, locked] = view.items();
    expect(cancel?.className).toContain("text-status-danger");
    expect(open?.className).not.toContain("text-status-danger");
    act(() => locked?.click());
    expect(spies.locked).not.toHaveBeenCalled();
    act(() => open?.click());
    expect(spies.open).toHaveBeenCalledTimes(1);
    expect(view.trigger()?.getAttribute("aria-expanded")).toBe("false");
    view.done();
  });
});
