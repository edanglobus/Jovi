// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look; Appearance page; Permissions, B672).
// Settings > Appearance in the whole web app: the pick must reach every page, not only this one.
import { BACKGROUND_CHOICES, type BusinessActions } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { A, OWNER_ACTIONS } from "../../../../test/auth.fake";
import { scenesIn } from "../../../../test/street-layout.fake";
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

  it("Given Same as computer is pressed on a computer set to dark, then the app is dark, and light when the computer turns light", async () => {
    const { computer } = await open({ isDark: true });
    const before = look();

    choice("Same as computer").click();
    await becomes("dark");
    computer.turnDark(false);
    await becomes("light");

    expect(before).toBe("light");
    expect(picked()).toEqual(["Same as computer"]);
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
        "Only you see this, on this computer. Your customers and your team don't.",
      );
    },
  );

  it("Given a screen reader, when Look is used, then it is one group of radio choices and the picked one is said", async () => {
    await open();

    const names = groups().map(nameOf);

    expect(names.filter((name) => name === "Look")).toHaveLength(1);
    expect(radios().map(nameOf)).toEqual(["Light", "Dark", "Same as computer"]);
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
    "Bax's street",
    "The S road",
    "The workshop",
    "Tool town",
    "Lights on",
    "Kites and stars",
    "Bax up close",
    "Sky",
    "Sand",
    "Sage",
  ];

  it("Given a screen reader, when Appearance opens, then Look and Background are each one group of radio choices, the picked one is said, and the note stays last", async () => {
    await open();

    const said = words(document.querySelector("main"));
    const line = "The pictures show on Today. The colors show on every page.";
    expect(groups().map(nameOf)).toEqual(["Look", "Background"]);
    expect(radios("Background").map(nameOf)).toEqual(NAMES);
    expect(picked("Background")).toEqual(["Clean"]);
    expect(said).toContain(line);
    expect(said.indexOf("Only you see this")).toBeGreaterThan(said.indexOf(line));
  });

  it("Given Appearance, then each background with a picture shows its own small one (B781)", async () => {
    await open();

    const drawings = radios("Background").map((one) => scenesIn(one.closest("label") ?? one));
    expect(drawings.map((found) => found.length)).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0]);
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
    await becomesBackground("street");

    expect(picked("Background")).toEqual(["Bax's street"]);
    expect(nameOf(document.activeElement)).toBe("Bax's street");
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
