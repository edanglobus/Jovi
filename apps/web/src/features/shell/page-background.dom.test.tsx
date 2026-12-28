// Spec: agent-os/specs/2026-12-28-1000-full-page-backgrounds. Where the background is in the shell.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { AppShell } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = vi.hoisted(() => {
  // The store reads it once, on the first ask.
  localStorage.setItem("jovi.background", "sage");
  return "0193b6a0-7c00-7000-8000-00000000000a";
});
const never = new Promise(() => undefined);
vi.mock("../../api", () => ({ getApi: () => ({ call: () => never }) }));

const root = createRoot(document.body.appendChild(document.createElement("div")));
afterEach(() => act(() => root.unmount()));

it("Given a background, when the pages of the shell open, then it is behind all of the page and the page stands over it", async () => {
  for (const pathname of ["/", "/jobs", "/money", "/settings"]) {
    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <AppShell pathname={pathname} businesses={{ [A]: ["business.manage"] }}>
            <p>The page</p>
          </AppShell>
        </QueryClientProvider>,
      ),
    );

    const main = document.querySelector("main") as HTMLElement;
    const page = main.children[1] as HTMLElement;
    expect(main.style.position).toBe("relative");
    expect(main.firstElementChild?.className).toBe("page-background");
    expect(page.textContent).toContain("The page");
    expect(page.style.position).toBe("relative");
    // With its own layer, a page's drawer would open under the sidebar.
    expect([main.style.isolation, main.style.zIndex, page.style.zIndex]).toEqual(["", "", ""]);
  }
});
