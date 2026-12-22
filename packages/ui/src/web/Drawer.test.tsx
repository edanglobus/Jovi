// @vitest-environment happy-dom
// B343: the web Drawer (Base UI Dialog at the inline end). Escape, focus trap and return focus
// run in a real browser (visual/keys.spec.ts).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Button, Drawer } from "./index";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const drawer = (onOpenChange = vi.fn()) => (
  <Drawer
    open
    onOpenChange={onOpenChange}
    title="Job #1042"
    eyebrow="In progress"
    closeLabel="Close"
    footer={<Button>Close the job</Button>}
  >
    <p>Sarah Miller</p>
  </Drawer>
);

describe("@jovi/ui/web Drawer", () => {
  it('Given open, title and eyebrow, then a modal role="dialog" named by the title sits at the inline end, 440 px wide, with a close button named closeLabel, the body and the footer', () => {
    const view = mount(drawer());
    const panel = document.querySelector<HTMLElement>('[role="dialog"]');
    const titleId = panel?.getAttribute("aria-labelledby");
    expect(titleId ? document.getElementById(titleId)?.textContent : null).toBe("Job #1042");
    expect(panel?.getAttribute("aria-modal")).toBe("true");
    expect(panel?.className).toContain("end-0");
    expect(panel?.className).toContain("w-[440px]");
    expect(panel?.textContent).toContain("In progress");
    expect(panel?.textContent).toContain("Sarah Miller");
    expect(panel?.textContent).toContain("Close the job");
    expect(panel?.querySelector('button[aria-label="Close"]')).not.toBeNull();
    view.done();
  });

  it("Given a click on the close button, then onOpenChange gets false", () => {
    const onOpenChange = vi.fn();
    const view = mount(drawer(onOpenChange));
    act(() => document.querySelector<HTMLElement>('button[aria-label="Close"]')?.click());
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    view.done();
  });
});
