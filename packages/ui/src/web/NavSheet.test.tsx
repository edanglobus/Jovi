// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2010-web-on-phones (B415). Escape and focus run in a real
// browser (visual/keys.spec.ts).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { NavSheet } from "./index";

it("Given `NavSheet` open, then a modal dialog named by its label sits at the inline start", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <NavSheet
        label="Menu"
        open
        onOpenChange={vi.fn()}
        trigger={<button type="button">Open</button>}
      >
        <nav aria-label="Main">Jobs</nav>
      </NavSheet>,
    ),
  );

  const panel = document.querySelector<HTMLElement>('[role="dialog"]');
  expect(panel?.getAttribute("aria-label")).toBe("Menu");
  expect(panel?.getAttribute("aria-modal")).toBe("true");
  expect(panel?.className).toContain("start-0");
  expect(panel?.textContent).toBe("Jobs");
  act(() => root.unmount());
  host.remove();
});
