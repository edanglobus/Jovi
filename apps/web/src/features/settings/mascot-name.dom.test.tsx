// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673). Its own file, as the
// character's name is another one in all of it.
import { afterEach, expect, it, vi } from "vitest";
import { A, OWNER_ACTIONS } from "../../../test/auth.fake";
import { close, newBrowser, openSignedIn, PAGE_MS, words } from "../../../test/whole-app.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.mock("@jovi/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@jovi/shared")>()),
  MASCOT_NAME: "Rex",
}));
vi.setConfig({ testTimeout: 20_000 });

afterEach(() => {
  close();
  vi.doUnmock("react-dom/client");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("Given another `MASCOT_NAME`, when Appearance opens, then the street has the new name", async () => {
  await openSignedIn("/settings/appearance", {
    businesses: { [A]: OWNER_ACTIONS },
    browser: newBrowser(),
  });

  await vi.waitFor(() => expect(words()).toContain("Same as computer"), PAGE_MS);

  expect(words()).toContain("Rex's street");
  expect(words()).not.toContain("Bax");
});
