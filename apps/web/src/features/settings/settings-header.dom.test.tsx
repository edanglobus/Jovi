// Spec: agent-os/specs/2026-12-23-2345-web-v4-last-parts (Settings header; Permissions).
// Appearance: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Appearance page, B672).
import { join } from "node:path";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cssRules, declared, focusRules } from "../../../test/css-rules";
import { LinkProvider, RouterLink } from "../ui";
import { SettingsHeader } from "./components/SettingsHeader";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const auth = vi.hoisted(() => ({ businesses: {} as Record<string, readonly string[]> }));
vi.mock("../auth", () => ({ useBusinesses: () => auth.businesses }));

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  auth.businesses = { "business-1": ["business.manage"] };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const links = () => [...host.querySelectorAll<HTMLAnchorElement>("nav a")];

describe("Settings header", () => {
  it('Given an owner on Settings, then "Settings", "Your business, your team and your own account." and the links Business, Job types, My account, Appearance (B672) and Help show', () => {
    act(() => root.render(<SettingsHeader picked="business" />));

    expect(host.querySelector("h1")?.textContent).toBe("Settings");
    expect(host.textContent).toContain("Your business, your team and your own account.");
    expect(links().map((one) => [one.textContent, one.getAttribute("href")])).toEqual([
      ["Business", "/settings"],
      ["Job types", "/settings/job-types"],
      ["My account", "/settings/account"],
      ["Appearance", "/settings/appearance"],
      ["Help", "/settings/help"],
    ]);
  });

  it('Given a tab is open, then only its link has `aria-current="page"`, and the tabs have no inline style', () => {
    const rules = cssRules(join(import.meta.dirname, "settings-tabs.css"));

    act(() => root.render(<SettingsHeader picked="jobTypes" />));

    const current = links().filter((one) => one.getAttribute("aria-current") === "page");
    expect(current.map((one) => one.textContent)).toEqual(["Job types"]);
    expect(links().filter((one) => one.hasAttribute("aria-current"))).toHaveLength(1);
    expect(host.querySelectorAll("nav[style], nav [style]")).toHaveLength(0);
    // The look (shape.md): the picked tab on bg/selected, each with a focus ring.
    const [picked, other] = [links()[1] as Element, links()[0] as Element];
    expect(declared(rules, picked, "background", "background-color").at(-1)).toBe(
      "var(--color-bg-selected)",
    );
    expect(declared(rules, other, "background", "background-color")).not.toContain(
      "var(--color-bg-selected)",
    );
    for (const link of links()) expect(focusRules(rules, link)).not.toHaveLength(0);
  });

  it('Given the router\'s own links on a tab under /settings, then only the open tab has `aria-current="page"`', async () => {
    const rootRoute = createRootRoute();
    const path = "/settings/job-types";
    const page = () => (
      <LinkProvider value={RouterLink}>
        <SettingsHeader picked="jobTypes" />
      </LinkProvider>
    );
    const router = createRouter({
      routeTree: rootRoute.addChildren([
        createRoute({ getParentRoute: () => rootRoute, path, component: page }),
      ]),
      history: createMemoryHistory({ initialEntries: [path] }),
    });

    await act(async () => {
      root.render(<RouterProvider router={router as never} />);
      await router.load();
    });

    const current = links().filter((one) => one.hasAttribute("aria-current"));
    expect(current.map((one) => one.textContent)).toEqual(["Job types"]);
  });
});

describe("Permissions", () => {
  it("Given someone who manages no business, then Settings shows only the My account, Appearance (B672) and Help tabs", () => {
    auth.businesses = { "business-1": ["job.create"] };

    act(() => root.render(<SettingsHeader picked="account" />));

    expect(links().map((one) => one.textContent)).toEqual(["My account", "Appearance", "Help"]);
  });
});
