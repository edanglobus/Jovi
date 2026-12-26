// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). Which pages are dark, in the
// whole web app. The first paint, before the app runs, is in use-look-on-page.test.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { A, OWNER_ACTIONS } from "../../../test/auth.fake";
import {
  close,
  LOGIN,
  type Load,
  load,
  logIn,
  logOut,
  look,
  newBrowser,
  openSignedIn,
  PAGE_MS,
  shows,
} from "../../../test/whole-app.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

// The whole page starts in each test, slower than a unit test on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

/** An owner's browser that keeps this look. */
function ownerWith(saved: string | null): Load {
  const browser = newBrowser();
  if (saved !== null) browser.local.setItem("jovi.look", saved);
  return { businesses: { [A]: OWNER_ACTIONS }, browser };
}
const becomes = (expected: string) => vi.waitFor(() => expect(look()).toBe(expected), PAGE_MS);

afterEach(() => {
  close();
  vi.doUnmock("react-dom/client");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("The look on the page (B672)", () => {
  it("Given Dark was chosen, when the page opens again, then it is dark", async () => {
    await openSignedIn("/settings/account", ownerWith("dark"));

    await shows("/settings/account", LOGIN.email);

    expect(look()).toBe("dark");
  });

  it("Given nothing was chosen, when the app opens on a computer set to dark, then it is Light", async () => {
    await openSignedIn("/settings/account", { ...ownerWith(null), isDark: true });

    await shows("/settings/account", LOGIN.email);

    expect(look()).toBe("light");
  });

  it("Given a saved value this version does not know, when the app opens, then it is Light and nothing breaks", async () => {
    await openSignedIn("/settings/account", { ...ownerWith("midnight"), isDark: true });

    await shows("/settings/account", LOGIN.email);

    expect(look()).toBe("light");
  });

  it("Given Same as computer, when the computer turns dark or light, then the app follows without a reload", async () => {
    const { computer } = await openSignedIn("/settings/account", ownerWith("device"));
    await shows("/settings/account", LOGIN.email);
    const before = look();

    computer.turnDark(true);
    await becomes("dark");
    computer.turnDark(false);
    await becomes("light");

    expect(before).toBe("light");
  });

  it("Given Dark, when log in opens, then it is light, and after log in the app is dark", async () => {
    await load("/log-in", ownerWith("dark"));
    await shows("/log-in", "Log in");
    const onLogIn = look();

    await logIn();
    await vi.waitFor(() => expect(location.pathname).toBe("/"), PAGE_MS);
    await becomes("dark");

    expect(onLogIn).toBe("light");
  });

  it("Given Dark was chosen, when the person signs out and in again, then log in is light and the app is still dark after log in", async () => {
    await openSignedIn("/settings/account", ownerWith("dark"));
    await shows("/settings/account", LOGIN.email);
    await becomes("dark");

    await logOut();
    await vi.waitFor(() => expect(location.pathname).toBe("/log-in"), PAGE_MS);
    await becomes("light");
    await logIn();

    await vi.waitFor(() => expect(location.pathname).toBe("/"), PAGE_MS);
    await becomes("dark");
  });

  it.each([
    ["/terms", "Terms"],
    ["/privacy", "Privacy"],
    ["/join", ""],
  ])(
    "Given Dark and someone who is logged in, when `%s` opens, then it is light",
    async (path, text) => {
      await openSignedIn(path, ownerWith("dark"));

      await shows(path, text);

      await becomes("light");
    },
  );
});
