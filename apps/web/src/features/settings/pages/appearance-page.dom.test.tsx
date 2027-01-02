// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look; Appearance page; Permissions, B672).
// Settings > Appearance in the whole web app: the pick must reach every page, not only this one.
import { BACKGROUND_CHOICES, type BusinessActions } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { A, OWNER_ACTIONS } from "../../../../test/auth.fake";
import { scenesIn } from "../../../../test/background-pictures.fake";
import {
  background,
  close,
  LOGIN,
  type Load,
  load,
  look,
  newBrowser,
  openSignedIn,
  PAGE_MS,
  shows,
  words,
} from "../../../../test/whole-app.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../../router";

// The whole page starts in each test, slower than a unit test on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

const PATH = "/settings/appearance";
const OWNER: BusinessActions = { [A]: OWNER_ACTIONS };
/** Sees the owner web, but manages no business. */
const NO_MANAGER: BusinessActions = { [A]: ["job.create", "job.view_all"] };

/** A part's name as a screen reader says it: its label, else its words without the hidden ones. */
function nameOf(node: Element | null | undefined): string {
  const label = node?.getAttribute("aria-label");
  if (label) return label;
  const by = node?.getAttribute("aria-labelledby");
  if (by)
    return by
      .split(/\s+/)
      .map((id) => nameOf(document.getElementById(id)))
      .join(" ");
  const copy = node?.cloneNode(true) as Element | undefined;
  for (const hidden of copy?.querySelectorAll('[aria-hidden="true"]') ?? []) hidden.remove();
  return words(copy);
}
const groups = () => [...document.querySelectorAll('[role="radiogroup"]')];
/** The choices of one group. */
const radios = (group = "Look") => [
  ...(groups()
    .find((one) => nameOf(one) === group)
    ?.querySelectorAll<HTMLElement>('[role="radio"]') ?? []),
];
const picked = (group = "Look") =>
  radios(group)
    .filter((one) => one.getAttribute("aria-checked") === "true")
    .map(nameOf);
function choice(name: string, group = "Look") {
  const found = radios(group).find((one) => nameOf(one) === name);
  if (!found) throw new Error(`no choice ${name}`);
  return found;
}

/** Opens Appearance, ready to press. */
async function open(options: Partial<Load> = {}) {
  const browser = options.browser ?? newBrowser();
  const page = await openSignedIn(PATH, { businesses: OWNER, ...options, browser });
  await vi.waitFor(() => expect(radios(), "the Look choices show").toHaveLength(3), PAGE_MS);
  return { ...page, browser };
}
const becomes = (expected: string) => vi.waitFor(() => expect(look()).toBe(expected), PAGE_MS);

afterEach(() => {
  close();
  vi.doUnmock("react-dom/client");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Look (B672)", () => {
  it("Given Dark is pressed in Appearance, when the press ends, then the whole app is dark at once, with no Save", async () => {
    await open();
    const before = look();

    choice("Dark").click();
    await becomes("dark");

    const buttons = [...document.querySelectorAll("button")].map(nameOf);
    expect(before).toBe("light");
    expect(picked()).toEqual(["Dark"]);
    expect(buttons).not.toContain("Save");
  });

  it("Given Dark is pressed, when another page opens and the page loads again, then it is still dark", async () => {
    const { browser } = await open();
    choice("Dark").click();
    await becomes("dark");

    document.querySelector<HTMLAnchorElement>('nav a[href="/settings/account"]')?.click();
    await shows("/settings/account", LOGIN.email);
    const onOther = look();
    await load(PATH, { businesses: OWNER, browser });
    await vi.waitFor(() => expect(picked()).toEqual(["Dark"]), PAGE_MS);

    expect([onOther, look()]).toEqual(["dark", "dark"]);
  });

  it("Given Same as device is pressed on a computer set to dark, then the app is dark, and light when the computer turns light", async () => {
    const { computer } = await open({ isDark: true });
    const before = look();

    choice("Same as device").click();
    await becomes("dark");
    computer.turnDark(false);
    await becomes("light");

    expect(before).toBe("light");
    expect(picked()).toEqual(["Same as device"]);
  });

  it("Given the browser refuses to save, when Dark is pressed, then it works until the page closes", async () => {
    const { browser } = await open();
    browser.local.setItem.mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });

    choice("Dark").click();
    await becomes("dark");
    await load(PATH, { businesses: OWNER, browser });
    await vi.waitFor(() => expect(picked()).toEqual(["Light"]), PAGE_MS);

    expect(look()).toBe("light");
  });
});

describe("Appearance page (B672)", () => {
  it.each([
    ["an owner", OWNER],
    ["someone who manages no business", NO_MANAGER],
  ])(
    "Given %s, when they open Settings, then they can open Appearance and it shows what is on now",
    async (_, businesses) => {
      const browser = newBrowser();
      browser.local.setItem("jovi.look", "dark");
      await openSignedIn("/settings/account", { businesses, browser });
      await shows("/settings/account", LOGIN.email);

      document.querySelector<HTMLAnchorElement>(`nav a[href="${PATH}"]`)?.click();
      await vi.waitFor(() => expect(picked()).toEqual(["Dark"]), PAGE_MS);

      const current = document.querySelector('nav[aria-label="Settings"] [aria-current="page"]');
      expect(location.pathname).toBe(PATH);
      expect(words(current)).toBe("Appearance");
      expect(words()).toContain(
        "Only you see this, on this device. Your customers and your team don't.",
      );
    },
  );

  it("Given a screen reader, when Look is used, then it is one group of radio choices and the picked one is said", async () => {
    await open();

    const names = groups().map(nameOf);

    expect(names.filter((name) => name === "Look")).toHaveLength(1);
    expect(radios().map(nameOf)).toEqual(["Light", "Dark", "Same as device"]);
    expect(picked()).toEqual(["Light"]);
  });

  it("Given a keyboard, when an arrow key is pressed in Look, then the pick moves and the app is dark at once", async () => {
    await open();
    const light = choice("Light");

    light.focus();
    light.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
    );
    await becomes("dark");

    expect(picked()).toEqual(["Dark"]);
    expect(nameOf(document.activeElement)).toBe("Dark");
  });

  it("Given one person changes it, when a teammate opens the app on their own computer, then theirs did not change", async () => {
    await open();
    choice("Dark").click();
    await becomes("dark");

    await open({ browser: newBrowser() });

    expect(picked()).toEqual(["Light"]);
    expect(look()).toBe("light");
  });
});

// Spec: agent-os/specs/2027-01-02-1000-clock-choice
describe("Clock (B1040)", () => {
  /** As the page is now: each load has its own modules. */
  async function time() {
    const { formatTime } = await import("@jovi/shared");
    return formatTime("2026-12-22T19:30:00Z", { locale: "en-US", timeZone: "America/New_York" });
  }

  it("Given 24-hour is pressed, then times follow at once and after a reload, and a teammate's computer stays AM/PM", async () => {
    const { browser } = await open();
    const before = [radios("Clock").map(nameOf), picked("Clock"), await time()];

    choice("24-hour", "Clock").click();
    await vi.waitFor(() => expect(picked("Clock")).toEqual(["24-hour"]), PAGE_MS);
    const now = await time();
    await load(PATH, { businesses: OWNER, browser });
    await vi.waitFor(() => expect(picked("Clock")).toEqual(["24-hour"]), PAGE_MS);

    expect(before).toEqual([["AM/PM", "24-hour"], ["AM/PM"], "2:30 PM"]);
    expect([now, browser.local.getItem("jovi.clock")]).toEqual(["14:30", "24"]);
    expect(await time()).toBe("14:30");
    await open({ browser: newBrowser() });
    expect(picked("Clock")).toEqual(["AM/PM"]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The switch, B893).
describe("New look (B893)", () => {
  const box = () =>
    [...document.querySelectorAll<HTMLButtonElement>('main [role="checkbox"]')].find((one) =>
      [...one.labels].some((label) => words(label) === "New look"),
    );
  const isOn = () => box()?.getAttribute("aria-checked");
  const page = () => document.documentElement.dataset.newLook;
  const withSetting = (setting: string) => ({ config: { EXPO_PUBLIC_NEW_LOOK: setting } });

  it.each(["", "off"])(
    'Given `EXPO_PUBLIC_NEW_LOOK` is "%s", when the web opens, then every page looks as today and Appearance has no "New look"',
    async (setting) => {
      const browser = newBrowser();
      browser.local.setItem("jovi.new-look", "on");

      await open({ browser, ...withSetting(setting) });

      expect([box(), page()]).toEqual([undefined, "off"]);
    },
  );

  it('Given `choice`, when a person turns "New look" on, then this browser shows it at once and after a reload, another one does not, and off brings today back', async () => {
    const { browser } = await open(withSetting("choice"));
    const before = [isOn(), page()];

    box()?.click();
    await vi.waitFor(() => expect(page()).toBe("on"), PAGE_MS);
    await load(PATH, { businesses: OWNER, browser, ...withSetting("choice") });
    await vi.waitFor(() => expect(isOn()).toBe("true"), PAGE_MS);
    const reloaded = page();
    box()?.click();
    await vi.waitFor(() => expect(page()).toBe("off"), PAGE_MS);

    expect(before).toEqual(["false", "off"]);
    expect(reloaded).toBe("on");
    await open({ browser: newBrowser(), ...withSetting("choice") });
    expect([isOn(), page()]).toEqual(["false", "off"]);
  });

  it('Given `on`, then everyone sees the new look and Appearance has no "New look"', async () => {
    await open(withSetting("on"));

    expect([box(), page()]).toEqual([undefined, "on"]);
  });

  it("Given the new look (B916), then the small pages of the looks and of Clean have its colors, whatever background the person has", async () => {
    const browser = newBrowser();
    browser.local.setItem("jovi.background", "road");
    await open({ browser, ...withSetting("on") });

    const pages = [...radios(), choice("Clean", "Background"), choice("The S road", "Background")];
    const shown = pages.map((one) =>
      [...one.querySelectorAll<HTMLElement>("[data-look]")].map(
        ({ dataset }) => dataset.background,
      ),
    );

    expect(shown).toEqual([
      ["servlex"],
      ["servlex"],
      ["servlex", "servlex"],
      ["servlex"],
      ["road"],
    ]);
  });

  it("Given a page that is not rebuilt, when the new look is on, then it has the new page color, and a background the person picked stays", async () => {
    await open(withSetting("on"));
    const alone = background();

    choice("Sand", "Background").click();
    await vi.waitFor(() => expect(background()).toBe("sand"), PAGE_MS);

    expect(alone).toBe("servlex");
    // For the first paint of the next visit (public/look.js).
    expect(localStorage.getItem("jovi.new-look-shown")).toBe("on");
  });
});

describe("Permissions (B672)", () => {
  it("Given Appearance, when a look is picked, then nothing is sent to the API and nothing about it is read", async () => {
    const { fetch } = await open();
    const asked = () =>
      fetch.mock.calls.map(([input, init]) => `${String(input)} ${String(init?.body ?? "")}`);
    // What the shell itself reads comes first.
    let seen = -1;
    await vi.waitFor(
      () => {
        const before = seen;
        seen = asked().length;
        expect(seen).toBe(before);
      },
      { timeout: PAGE_MS, interval: 200 },
    );

    choice("Dark").click();
    await becomes("dark");
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(asked().slice(seen)).toEqual([]);
    expect(asked().filter((one) => /appearance|look|dark/i.test(one))).toEqual([]);
  });
});

describe("Background (B673)", () => {
  const becomesBackground = (expected: string) =>
    vi.waitFor(() => expect(background()).toBe(expected), PAGE_MS);
  const NAMES = [
    "Clean",
    "Sky",
    "Sand",
    "Sage",
    "Bax's street",
    "The S road",
    "The workshop",
    "Tool town",
    "Lights on",
    "Kites and stars",
    "Bax up close",
  ];

  it("Given a screen reader, when Appearance opens, then Look, Clock and Background are each one group of radio choices, the picked one is said, and the note stays last", async () => {
    await open();

    const said = words(document.querySelector("main"));
    const line = "It fills every page, behind your cards.";
    expect(groups().map(nameOf)).toEqual(["Look", "Clock", "Background"]);
    expect(radios("Background").map(nameOf)).toEqual(NAMES);
    // Regular and Special (B1022).
    expect([...document.querySelectorAll("main h3")].map(nameOf)).toEqual(["Regular", "Special"]);
    expect(picked("Background")).toEqual(["Clean"]);
    expect(said).toContain(line);
    expect(said.indexOf("Only you see this")).toBeGreaterThan(said.indexOf(line));
  });

  it("Given Appearance, then each background with a picture shows its own small one (B781)", async () => {
    await open();

    const drawings = radios("Background").map((one) => scenesIn(one.closest("label") ?? one));
    expect(drawings.map((found) => found.length)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
    expect(new Set(drawings.flat()).size).toBe(6);
  });

  it("Given Sand is pressed, then the whole app has it at once, the look stays, nothing goes to the API, and a teammate's computer stays Clean", async () => {
    const { fetch } = await open();

    choice("Sand", "Background").click();
    await becomesBackground("sand");

    const asked = fetch.mock.calls.map(
      ([input, init]) => `${String(input)} ${String(init?.body ?? "")}`,
    );
    expect([look(), ...picked(), ...picked("Background")]).toEqual(["light", "Light", "Sand"]);
    expect(asked.filter((one) => /background|sand|appearance/i.test(one))).toEqual([]);
    await open({ browser: newBrowser() });
    expect([background(), ...picked("Background")]).toEqual(["clean", "Clean"]);
  });

  it("Given a keyboard, when an arrow key is pressed in Background, then the pick moves and the page has it at once", async () => {
    await open();
    const clean = choice("Clean", "Background");

    clean.focus();
    clean.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
    );
    await becomesBackground("sky");

    expect(picked("Background")).toEqual(["Sky"]);
    expect(nameOf(document.activeElement)).toBe("Sky");
  });

  it("Given Dark is on, then each small picture shows its own background in Dark, whatever the page has", async () => {
    const browser = newBrowser();
    browser.local.setItem("jovi.look", "dark");
    browser.local.setItem("jovi.background", "sage");

    await open({ browser });

    const shown = radios("Background").map((one) => {
      const page = one.querySelector<HTMLElement>("[data-background]");
      return [page?.dataset.look, page?.dataset.background];
    });
    expect(shown).toEqual(BACKGROUND_CHOICES.map((background) => ["dark", background]));
  });
});
