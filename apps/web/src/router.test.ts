// Spec: agent-os/specs/2026-12-14-2230-web-layout (Shell and sidebar). The eight section pages
// hang on one pathless shell layout route; /log-in stays a bare page under the root.
import { describe, expect, it } from "vitest";
import { router } from "./router";

type RouteNode = { id: string; parentRoute?: RouteNode; options: Record<string, unknown> };
const byPath = router.routesByPath as unknown as Record<string, RouteNode | undefined>;
const SECTION_PATHS = [
  "/",
  "/calendar",
  "/jobs",
  "/customers",
  "/money",
  "/insights",
  "/team",
  "/settings",
];

describe("router", () => {
  it("Given a signed-in owner, when any section page opens, then it renders inside the shell layout route", () => {
    const parents = SECTION_PATHS.map((path) => byPath[path]?.parentRoute);
    const shell = parents[0];

    expect(parents.every((parent) => parent !== undefined)).toBe(true);
    expect(shell?.id).not.toBe("__root__");
    expect(parents.every((parent) => parent === shell)).toBe(true);
    expect(shell?.parentRoute?.id).toBe("__root__");
  });

  it("Given the log in page, when it shows, then there is no sidebar (it is not under the shell)", () => {
    const logIn = byPath["/log-in"];

    expect(logIn?.parentRoute?.id).toBe("__root__");
  });

  it("Given a URL that matches no page, then the router has a not found page", () => {
    const shell = byPath["/jobs"]?.parentRoute;

    expect(
      Boolean(
        (router.options as Record<string, unknown>).notFoundComponent ??
          shell?.options.notFoundComponent,
      ),
    ).toBe(true);
  });
});
