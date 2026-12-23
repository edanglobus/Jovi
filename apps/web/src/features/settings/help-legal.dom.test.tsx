// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Links). Help's Terms and Privacy rows
// with the real switch: help-page.dom.test.tsx sets its own.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { HelpPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../../api", () => ({ getApi: () => ({ call: async () => undefined }) }));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ "0193b6a0-7c00-7000-8000-00000000000a": ["business.manage"] }),
  useUserId: () => "user-avi",
  getWebAuth: () => ({ sessionRun: { current: () => 0, subscribe: () => () => undefined } }),
  logOut: async () => undefined,
}));
vi.mock("../../config", () => ({
  getConfig: () => ({
    EXPO_PUBLIC_APP_ENV: "local",
    EXPO_PUBLIC_API_URL: "https://api.example.com",
  }),
}));

describe("Help: Terms and Privacy (B325)", () => {
  it("Given web Settings > Help, then the Terms and Privacy rows show with no mock of the switch", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const router = createRouter({
      routeTree: createRootRoute({ component: HelpPage }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });

    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router as never} />
        </QueryClientProvider>,
      );
    });
    await act(async () => {
      await router.load();
    });
    const row = (href: string) => host.querySelector(`a[href="${href}"]`)?.textContent;
    const shown = [host.textContent, row("/terms"), row("/privacy")];
    act(() => root.unmount());

    expect(shown).toEqual([
      expect.stringContaining("Version"),
      expect.stringContaining("Terms of Service"),
      expect.stringContaining("Privacy Policy"),
    ]);
  });
});
