// @vitest-environment happy-dom
// B342: the web Checkbox (Base UI): named by its label, 24 px hit target.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./index";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** The <label for> that names the box. */
const labelOf = (host: HTMLElement, box: Element | null) =>
  box?.id ? host.querySelector(`label[for="${box.id}"]`) : null;

describe("@jovi/ui/web Checkbox", () => {
  it('Given label="Select row", then a role="checkbox" element is named by the label and aria-checked follows checked', () => {
    const on = mount(<Checkbox label="Select row" checked />);
    const box = on.host.querySelector('[role="checkbox"]');
    expect(box?.getAttribute("aria-checked")).toBe("true");
    expect(labelOf(on.host, box)?.textContent).toBe("Select row");
    on.done();

    const off = mount(<Checkbox label="Select row" checked={false} hideLabel />);
    const offBox = off.host.querySelector('[role="checkbox"]');
    expect(offBox?.getAttribute("aria-checked")).toBe("false");
    const text = labelOf(off.host, offBox);
    expect(text?.textContent).toBe("Select row");
    expect(text?.className).toContain("sr-only");
    off.done();
  });

  it("Given a click, then onCheckedChange gets the new value, and a second click unticks (Space comes from the native button)", () => {
    const onCheckedChange = vi.fn();
    const view = mount(<Checkbox label="Select row" onCheckedChange={onCheckedChange} />);
    const box = view.host.querySelector<HTMLElement>('[role="checkbox"]');
    expect(box?.tagName).toBe("BUTTON");
    act(() => box?.click());
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
    act(() => box?.click());
    expect(onCheckedChange.mock.calls).toEqual([[true], [false]]);
    view.done();
  });

  it("Given the checkbox, then its hit target is 24 px, the box is 16 px with border-border-strong, and checked it fills bg-fg-brand with the check icon", () => {
    const out = renderToStaticMarkup(<Checkbox label="Select row" defaultChecked />);
    expect(out).toMatch(
      /role="checkbox"[^>]*class="[^"]*size-6|class="[^"]*size-6[^"]*"[^>]*role="checkbox"/,
    );
    expect(out).toContain("size-4");
    expect(out).toContain("border-border-strong");
    expect(out).toContain("bg-fg-brand");
    expect(out).toContain("lucide-check");
    expect(out).toContain("ring-focus-ring");
  });

  it('Given indeterminate, then the box is aria-checked="mixed", filled, with the minus icon', () => {
    const view = mount(<Checkbox label="Select all rows" hideLabel indeterminate />);
    const box = view.host.querySelector('[role="checkbox"]');
    expect(box?.getAttribute("aria-checked")).toBe("mixed");
    expect(box?.innerHTML).toContain("group-data-indeterminate:bg-fg-brand");
    expect(box?.innerHTML).toContain("lucide-minus");
    expect(box?.innerHTML).not.toContain("lucide-check");
    view.done();
  });

  it("Given native props (name, required, aria-*), then they reach the checkbox", () => {
    const view = mount(
      <Checkbox label="Select row" name="rows" required aria-describedby="hint" />,
    );
    const box = view.host.querySelector('[role="checkbox"]');
    expect(box?.getAttribute("aria-describedby")).toBe("hint");
    expect(box?.getAttribute("aria-required")).toBe("true");
    expect(view.host.querySelector('input[name="rows"]')).not.toBeNull();
    view.done();
  });
});
