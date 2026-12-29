// @vitest-environment happy-dom
// B322, spec 2026-12-23-0044-web-setup-first-steps (Look): one step of a setup beside a picture.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepPage } from "./index";

function mount(node: React.ReactElement, width = 1440) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width >= Number(query.match(/min-width:\s*(\d+)px/)?.[1] ?? 0),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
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

const page = (
  <StepPage
    logo="Servlex"
    step={2}
    stepCount={4}
    stepLabel="Step 2 of 4"
    title="What is your business called?"
    subtitle="Customers see this."
    actions={<button type="button">Continue</button>}
    corner={<a href="/">Finish later</a>}
    aside={<p>Picture</p>}
  >
    Fields
  </StepPage>
);

afterEach(() => vi.unstubAllGlobals());

describe("@jovi/ui/web StepPage", () => {
  it("Given StepPage, then the title is the page's one h1 in main, the step is a text, and there is a bar per step hidden from screen readers", () => {
    const view = mount(page);

    const main = view.host.querySelector("main");
    const bars = view.host.querySelectorAll(
      '[aria-hidden="true"] [data-step], [data-step][aria-hidden="true"]',
    );

    expect(view.host.querySelectorAll("h1")).toHaveLength(1);
    expect(main?.querySelector("h1")?.textContent).toBe("What is your business called?");
    expect(main?.textContent).toContain("Step 2 of 4");
    expect(main?.textContent).toContain("Fields");
    expect(main?.textContent).toContain("Continue");
    expect(view.host.textContent).toContain("Finish later");
    expect([...bars].map((one) => one.getAttribute("data-step"))).toEqual([
      "done",
      "done",
      "open",
      "open",
    ]);
    view.done();
  });

  // B917, spec 2026-12-28-1400-servlex-look
  it("Given the new look, then the bars of the steps so far are blue; today's stay black", () => {
    const view = mount(page);
    const bar = (step: string) => view.host.querySelector(`[data-step="${step}"]`)?.className;

    expect(bar("done")).toMatch(/\bbg-text-primary look:bg-step-accepted\b/);
    expect(bar("open")).not.toContain("look:");
    view.done();
  });

  it("Given the aside, then it is hidden from screen readers, and not in the page under 900 px", () => {
    const wide = mount(page, 900);
    const shown = [...wide.host.querySelectorAll("p")].find((one) => one.textContent === "Picture");
    const isHidden = shown?.closest('[aria-hidden="true"]') !== null;
    wide.done();
    const narrow = mount(page, 899);

    expect(shown).toBeDefined();
    expect(isHidden).toBe(true);
    expect(narrow.host.textContent).not.toContain("Picture");
    expect(narrow.host.textContent).toContain("Fields");
    narrow.done();
  });

  // B472, spec 2026-12-23-1430-web-setup-last-steps (Ready).
  it("Given no step, then the title shows with no bars and no step label", () => {
    const view = mount(
      <StepPage logo="Servlex" title="You're ready." actions={<button type="button">Go</button>}>
        Rows
      </StepPage>,
    );

    expect(view.host.querySelector("main h1")?.textContent).toBe("You're ready.");
    expect(view.host.querySelectorAll("[data-step]")).toHaveLength(0);
    expect(view.host.querySelector("main")?.textContent).toBe("You're ready.RowsGo");
    view.done();
  });
});
