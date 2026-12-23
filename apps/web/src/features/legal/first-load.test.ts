// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (The pages). The long text lives in
// `content/terms.ts` and `content/privacy.ts` (shape.md); nothing the web starts with may load it.
import { describe, expect, it, vi } from "vitest";
import { isLazy, pageOf } from "../../../test/section-pages";

type PageRoute = { options: { component?: unknown }; parentRoute?: { id: string } };

const loaded = vi.hoisted(() => [] as string[]);
vi.mock("./content/terms", async (importOriginal) => {
  loaded.push("terms");
  return importOriginal<object>();
});
vi.mock("./content/privacy", async (importOriginal) => {
  loaded.push("privacy");
  return importOriginal<object>();
});

describe("legal pages, first load (B325)", () => {
  it("Given the web's first load, then no text of the two pages is in it: each page loads on its own", async () => {
    const { router } = await import("../../router");
    const routes = router.routesByPath as unknown as Record<string, PageRoute | undefined>;
    const atStart = [...loaded];

    const areLazy = [isLazy(routes["/terms"]), isLazy(routes["/privacy"])];
    await pageOf(routes["/terms"]);
    await pageOf(routes["/privacy"]);

    expect(areLazy).toEqual([true, true]);
    expect(atStart).toEqual([]);
    expect([...loaded].sort()).toEqual(["privacy", "terms"]);
    // Bare pages: no sidebar around them.
    expect(routes["/terms"]?.parentRoute?.id).toBe("__root__");
    expect(routes["/privacy"]?.parentRoute?.id).toBe("__root__");
  }, 20_000);
});
