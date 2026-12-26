// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). Which pages are dark, in the
// whole web app. The first paint, before the app runs, is in use-look-on-page.test.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { A, OWNER_ACTIONS } from "../../../test/auth.fake";
import { streetIn } from "../../../test/street-layout.fake";
import {
  background,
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
  words,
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

describe("The background on the page (B673)", () => {
  function keeps(saved: string): Load {
    const load = ownerWith("dark");
    load.browser.local.setItem("jovi.background", saved);
    return load;
  }
  const hasBackground = (expected: string) =>
    vi.waitFor(() => expect(background()).toBe(expected), PAGE_MS);

  it.each([
    ["sand", "sand"],
    ["beach", "clean"],
  ])("Given `%s` is saved, when any page opens, then it is %s", async (saved, shown) => {
    await openSignedIn("/settings/account", keeps(saved));

    await shows("/settings/account", LOGIN.email);

    expect([look(), background()]).toEqual(["dark", shown]);
  });

  it("Given Sage was chosen, when the person signs out and in again, then log in is Clean and the app is still Sage", async () => {
    await openSignedIn("/settings/account", keeps("sage"));
    await shows("/settings/account", LOGIN.email);
    await hasBackground("sage");

    await logOut();
    await vi.waitFor(() => expect(location.pathname).toBe("/log-in"), PAGE_MS);
    await hasBackground("clean");
    await logIn();

    await vi.waitFor(() => expect(location.pathname).toBe("/"), PAGE_MS);
    await hasBackground("sage");
  });

  it("Given Sky and someone who is logged in, when terms opens, then it is Clean", async () => {
    await openSignedIn("/terms", keeps("sky"));

    await shows("/terms", "Terms");

    await hasBackground("clean");
  });

  it("Given the street, when Today and then Jobs opens, then both have the street's colors and only Today has the picture", async () => {
    await openSignedIn("/", keeps("street"));
    await vi.waitFor(() => expect(streetIn()).toContain("sky-night"), PAGE_MS);
    const onToday = background();

    document.querySelector<HTMLAnchorElement>('nav a[href="/jobs"]')?.click();
    await vi.waitFor(() => {
      expect(location.pathname).toBe("/jobs");
      expect(words(document.querySelector("h1"))).toBe("Jobs");
    }, PAGE_MS);

    expect([onToday, background()]).toEqual(["street", "street"]);
    expect(streetIn()).toEqual([]);
  });
});
