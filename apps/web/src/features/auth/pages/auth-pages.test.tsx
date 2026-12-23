// Spec: agent-os/specs/2026-12-14-2205-web-login (Log in page, Owners only, Text and styles).
// Words and look: design/v4/login (B449, spec 2026-12-22-2330-log-in-v4).

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCT_NAME } from "@jovi/shared";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONFIGURED, loadPage, STAY_LOGGED_IN, stubBrowser } from "../../../../test/auth.fake";
import { en } from "../../../i18n/en";

const featureRoot = fileURLToPath(new URL("..", import.meta.url));

/** renderToString escapes quotes, so compare with the escaped words. */
const html = (word: string) => word.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");
const fromHtml = (text: string) =>
  text
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

/** Every piece of text a person can read: text between tags plus placeholder, aria-label, alt and title. */
function wordsOn(page: string): string[] {
  const text = page
    .replace(/<!--.*?-->/g, "")
    .split(/<[^>]+>/)
    .map((part) => fromHtml(part).trim())
    .filter((part) => part !== "");
  const attributes = [...page.matchAll(/\s(?:placeholder|aria-label|alt|title)="([^"]*)"/g)].map(
    (match) => fromHtml(match[1] ?? "").trim(),
  );
  return [...text, ...attributes].filter((part) => part !== "");
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

async function renderPages(values: Record<string, string> = CONFIGURED) {
  stubBrowser();
  const { auth } = await loadPage(values);
  const { t } = await import("../../../i18n");
  return {
    t,
    logIn: renderToString(<auth.LogInPage />),
    createAccount: renderToString(<auth.CreateAccountPage />),
    usePhoneApp: renderToString(<auth.UsePhoneAppPage />),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("log in page", () => {
  it('Given no one signed in, when any web page opens, then the log in page shows with "Welcome back", the subtitle and no sidebar', async () => {
    const { logIn, t } = await renderPages();

    expect(t("logIn.title")).toBe("Welcome back");
    expect(t("logIn.subtitle")).toBe("Log in to see where the day stands.");
    expect(logIn).toContain(html(t("logIn.title")));
    expect(logIn).toContain(html(t("logIn.subtitle")));
    expect(logIn).not.toMatch(/<(nav|aside)\b/);
    expect(logIn).not.toMatch(/technician/i);
  });

  // B449, B545
  it("Given the mascot's picture, then it adds no words a screen reader reads but the headline", async () => {
    const { logIn } = await renderPages();

    const pictures = logIn.match(/<img[^>]*>/g) ?? [];
    expect(pictures.length).toBeGreaterThan(0);
    for (const picture of pictures) expect(picture).toContain('alt=""');
    expect(wordsOn(logIn)).toContain("See what needs you, then get on with the day.");
  });

  // B545
  it("Given log in and create account, then the mascot with the app is beside the form", async () => {
    const { logIn, createAccount } = await renderPages();

    for (const page of [logIn, createAccount]) {
      // In the panel, and small beside the logo for a phone's browser.
      expect(page.match(/<img[^>]*mascot-with-app/g)).toHaveLength(2);
    }
  });
});

describe("use the phone app page", () => {
  it('Given a signed-in person without job.view_all in any business (a tech), when the web opens, then they see "use the phone app" and no owner page', async () => {
    const { usePhoneApp, t } = await renderPages();

    expect(t("usePhoneApp.body")).toBe(`Technicians use the ${PRODUCT_NAME} phone app`);
    expect(usePhoneApp).toContain(html(t("usePhoneApp.title")));
    expect(usePhoneApp).toContain(html(t("usePhoneApp.body")));
    expect(usePhoneApp).not.toMatch(/<(nav|aside)\b/);
  });

  it('Given the "use the phone app" page, then it has a "Log out" button', async () => {
    const { usePhoneApp, t } = await renderPages();

    expect(t("usePhoneApp.logOut")).toBe("Log out");
    expect(usePhoneApp).toMatch(new RegExp(`<button[^>]*>[^<]*${t("usePhoneApp.logOut")}`));
  });
});

describe("text and styles", () => {
  it('Given the log in and "use the phone app" pages, then every word comes from t() and every color from a tokens.css variable', async () => {
    const { logIn, usePhoneApp } = await renderPages();
    const allTexts = new Set(
      Object.values(en).flatMap((entry) =>
        typeof entry === "string" ? [entry] : Object.values(entry),
      ),
    );
    const colorProperty =
      /(?:^|[\s{;,])(color|background(?:-color)?|backgroundColor|border(?:-[a-z]+)?-color|border[A-Z]?[a-z]*Color|border|outline|fill|stroke|box-shadow|boxShadow)\s*:\s*([^;}\n]+)/g;
    const rawColor =
      /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|\b(?:white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink)\b/i;
    const sources = filesUnder(featureRoot)
      .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.(test|fake)\.tsx?$/.test(file))
      .map((file) => readFileSync(file, "utf8"));

    const notFromT = [...wordsOn(logIn), ...wordsOn(usePhoneApp)].filter(
      (word) => !allTexts.has(word),
    );
    const rawColors = sources.flatMap((source) =>
      [...source.matchAll(colorProperty)]
        .map((match) => match[0].trim())
        .filter((declaration) => rawColor.test(declaration)),
    );

    expect(notFromT).toEqual([]);
    expect(rawColors).toEqual([]);
    // Since B565 auth has no colors of its own: all come from `@jovi/ui/web`.
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.filter((source) => source.includes("var(--color-"))).toEqual([]);
  });
});

// B118: spec agent-os/specs/2026-12-15-0135-web-stay-logged-in
describe("stay logged in checkbox (B118)", () => {
  const STAY = "Stay logged in for 30 days";
  const checkboxes = (page: string) => [...page.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)];

  it('Given EXPO_PUBLIC_WEB_STAY_LOGGED_IN is on, when the log in page opens, then a "Stay logged in for 30 days" checkbox shows unchecked', async () => {
    const { logIn } = await renderPages(STAY_LOGGED_IN);

    const boxes = checkboxes(logIn);

    expect(boxes).toHaveLength(1);
    expect(boxes[0]?.[0]).not.toMatch(/\schecked/);
    expect(wordsOn(logIn)).toContain(STAY);
  });

  it.each([
    ["off", { ...CONFIGURED, EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "off" }],
    ["missing", CONFIGURED],
  ])(
    "Given the flag is %s, when the log in page opens, then no checkbox shows",
    async (_case, values) => {
      const { logIn } = await renderPages(values);

      const boxes = checkboxes(logIn);

      expect(boxes).toEqual([]);
      expect(wordsOn(logIn)).not.toContain(STAY);
    },
  );
});

// B134: spec agent-os/specs/2026-12-19-0730-web-password-login
// Design: design/web/new-team-actions-job-money-insights-and-log-in-web/auth-log-in-no-phone-code.png
describe("password log in page (B134)", () => {
  const STAY = "Stay logged in for 30 days";
  const checkboxes = (page: string) => [...page.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)];

  it('Given no one signed in, when the log in page shows, then it has "Welcome back", the subtitle, "Email or username", "Password", "Forgot password?" and "Log in", and no phone field', async () => {
    const { logIn } = await renderPages();

    const words = wordsOn(logIn);

    expect(words).toEqual(
      expect.arrayContaining([
        "Welcome back",
        "Log in to see where the day stands.",
        "Email or username",
        "Password",
        "Forgot password?",
        "Log in",
      ]),
    );
    expect(logIn).toMatch(/<input[^>]*autoComplete="username"|<input[^>]*autocomplete="username"/);
    expect(logIn).toMatch(/<input[^>]*type="password"/);
    expect(logIn).not.toMatch(/<input[^>]*type="tel"/);
    expect(words).not.toContain("Phone number");
    expect(words).not.toContain("Message and data rates may apply.");
  });

  it('Given webStayLoggedIn is off, when the log in page shows, then there is no "Stay logged in for 30 days" box; given it is on, then the box shows, unticked', async () => {
    const off = (await renderPages(CONFIGURED)).logIn;
    const on = (await renderPages(STAY_LOGGED_IN)).logIn;

    const offBoxes = checkboxes(off);
    const onBoxes = checkboxes(on);

    expect(offBoxes).toEqual([]);
    expect(wordsOn(off)).not.toContain(STAY);
    expect(onBoxes).toHaveLength(1);
    expect(onBoxes[0]?.[0]).not.toMatch(/\schecked/);
    expect(wordsOn(on)).toContain(STAY);
    expect(on).toMatch(/<input[^>]*type="password"/);
  });

  // B275 (spec 2026-12-19-0905-web-create-account) added "New here? Create an account".
  // B325 (spec 2026-12-23-0041-terms-privacy-pages) added Privacy and Terms. Help needs a log in.
  it('Given the log in page, when it shows, then it has "Create an account", Privacy and Terms, and no Help link', async () => {
    const { logIn } = await renderPages();

    const words = wordsOn(logIn);

    expect(words).toContain("Forgot password?");
    expect(words).toContain("Create an account");
    expect(words).toEqual(expect.arrayContaining(["Privacy", "Terms"]));
    expect(words.filter((word) => /help/i.test(word))).toEqual([]);
  });
});
