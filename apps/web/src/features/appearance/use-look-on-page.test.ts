// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). The first paint: the real
// `public/look.js`, run as the browser runs it before the app. It can't import the shared rule, so
// these tests hold the two together. The app's own part is in use-look-on-page.dom.test.tsx.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BACKGROUND_CHOICES,
  backgroundChoiceOf,
  JOIN_PATH,
  LEGAL_PAGES,
  LOOK_CHOICES,
  lookChoiceOf,
  shownLook,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { firstBackground, firstPaint } from "../../../test/first-paint.fake";

const webDir = join(import.meta.dirname, "../../..");
const LIGHT_PATHS = [
  "/log-in",
  "/create-account",
  JOIN_PATH,
  LEGAL_PAGES.terms,
  LEGAL_PAGES.privacy,
];
const APP_PATHS = ["/", "/jobs", "/settings/appearance", "/setup/business", "/no/such/page"];

describe("the first paint (B672)", () => {
  it("Given Dark was chosen, when the page opens again, then it is dark from the first paint", () => {
    const looks = APP_PATHS.map((path) => firstPaint({ path, saved: "dark" }));

    expect(looks).toEqual(APP_PATHS.map(() => "dark"));
  });

  it("Given nothing was chosen, when the page opens, then it is Light, also on a computer set to dark", () => {
    const looks = [false, true].map((isDark) => firstPaint({ isDark }));

    expect(looks).toEqual(["light", "light"]);
  });

  it("Given Dark, when log in, create account, join, terms or privacy opens, then it is light from the first paint", () => {
    const looks = LIGHT_PATHS.map((path) => [path, firstPaint({ path, saved: "dark" })]);

    expect(looks).toEqual(LIGHT_PATHS.map((path) => [path, "light"]));
  });

  it("Given a saved value this version does not know, when the page opens, then it is Light and nothing breaks", () => {
    const looks = ["midnight", "", "Dark", "toString"].map((saved) =>
      firstPaint({ saved, isDark: true }),
    );

    expect(looks).toEqual(["light", "light", "light", "light"]);
  });

  it("Given the browser refuses storage or can't say how the computer is set, when the page opens, then it is Light and nothing breaks", () => {
    const looks = [
      firstPaint({ refuses: "localStorage", isDark: true }),
      firstPaint({ refuses: "matchMedia", saved: "device", isDark: true }),
    ];

    expect(looks).toEqual(["light", "light"]);
  });

  it("Given any choice, computer and page, then the first paint is what the app shows right after, so nothing flashes", () => {
    const pages = [...LOOK_CHOICES, null, "midnight"].flatMap((saved) =>
      [false, true].flatMap((isDark) =>
        [...LIGHT_PATHS, ...APP_PATHS].map((path) => ({ saved, isDark, path })),
      ),
    );

    const painted = pages.map((page) => ({ ...page, look: firstPaint(page) }));

    expect(painted).toEqual(
      pages.map((page) => ({
        ...page,
        look: LIGHT_PATHS.includes(page.path)
          ? "light"
          : shownLook(lookChoiceOf(page.saved), page.isDark),
      })),
    );
  });

  it("Given index.html, then look.js is a plain script in `<head>` before the app's own, and no script is inline (`script-src 'self'`)", () => {
    const page = readFileSync(join(webDir, "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");

    const scripts = [...page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    const look = scripts.findIndex(([, attributes]) => /src="\/look\.js"/.test(attributes ?? ""));
    const app = scripts.findIndex(([, attributes]) => attributes?.includes('type="module"'));

    expect(look).toBeGreaterThanOrEqual(0);
    expect(scripts[look]?.[1]).not.toMatch(/type="module"|\b(?:defer|async)\b/);
    expect(scripts[look]?.index).toBeLessThan(page.indexOf("</head>"));
    expect(look).toBeLessThan(app);
    expect(scripts.map(([, , code]) => code?.trim())).toEqual(scripts.map(() => ""));
  });
});

describe("the first paint of the background (B673)", () => {
  it("Given any look, background, computer and page, then the first paint is what the app shows right after; log in, join and legal pages stay Light and Clean", () => {
    const pages = [...LOOK_CHOICES, null].flatMap((saved) =>
      [...BACKGROUND_CHOICES, null, "beach", "toString"].flatMap((savedBackground) =>
        [false, true].flatMap((isDark) =>
          [...LIGHT_PATHS, ...APP_PATHS].map((path) => ({ saved, savedBackground, isDark, path })),
        ),
      ),
    );

    const painted = pages.map((page) => ({
      ...page,
      look: firstPaint(page),
      background: firstBackground(page),
    }));

    expect(painted).toEqual(
      pages.map((page) => {
        const isLight = LIGHT_PATHS.includes(page.path);
        return {
          ...page,
          look: isLight ? "light" : shownLook(lookChoiceOf(page.saved), page.isDark),
          background: isLight ? "clean" : backgroundChoiceOf(page.savedBackground),
        };
      }),
    );
  });

  it("Given the browser refuses one of the two reads, when the page opens, then the other choice still shows", () => {
    const kept = { saved: "dark", savedBackground: "sand" };

    const shown = (["jovi.look", "jovi.background", "localStorage"] as const).map((refuses) => [
      firstPaint({ ...kept, refuses }),
      firstBackground({ ...kept, refuses }),
    ]);

    expect(shown).toEqual([
      ["light", "sand"],
      ["dark", "clean"],
      ["light", "clean"],
    ]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B894)
describe("the first paint of the new look", () => {
  it("Given styles that put a card behind words over a drawing, then the new look's own page color, which has no drawing, is left out as Clean is", () => {
    const files = [
      "src/features/ui/ui.css",
      "src/features/settings/job-types.css",
      "../../packages/ui/src/web/styles.css",
    ];

    const rules = files.flatMap(
      (file) =>
        readFileSync(join(webDir, file), "utf8").match(/\[data-background\]:not\(.*?\]\)/g) ?? [],
    );

    expect(new Set(rules)).toEqual(
      new Set(['[data-background]:not([data-background="clean"], [data-background="servlex"])']),
    );
  });

  it("Given the new look showed here last time, when a page opens, then Clean is the new page color from the first paint, a picked background stays, and log in and the legal pages stay Clean", () => {
    const kept = { shownNewLook: "on" };

    const app = APP_PATHS.map((path) => firstBackground({ ...kept, path }));
    const picked = firstBackground({ ...kept, savedBackground: "sand" });
    const light = LIGHT_PATHS.map((path) => firstBackground({ ...kept, path }));

    expect(new Set(app)).toEqual(new Set(["servlex"]));
    expect(picked).toBe("sand");
    expect(new Set(light)).toEqual(new Set(["clean"]));
    expect(firstBackground({ shownNewLook: "off" })).toBe("clean");
  });
});
