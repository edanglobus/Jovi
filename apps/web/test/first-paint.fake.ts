// Runs the real `public/look.js` as the browser does before the app (B672), and says which look and
// background (B673) are on `<html>` after it. Never shipped.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

const SCRIPT = join(import.meta.dirname, "../public/look.js");

interface Page {
  path?: string;
  saved?: string | null;
  savedBackground?: string | null;
  shownNewLook?: string | null;
  isDark?: boolean;
  /** What the browser refuses, as with cookies blocked. */
  refuses?: "localStorage" | "matchMedia" | "jovi.look" | "jovi.background";
}

/** The look on `<html>` after the script; none is Light, as the colors are without it. */
export const firstPaint = (page: Page) => paintedHtml(page).look ?? "light";

/** The background on `<html>` after the script, "none" when it set none. */
export const firstBackground = (page: Page) => paintedHtml(page).background ?? "none";

function paintedHtml({
  path = "/",
  saved = null,
  savedBackground = null,
  shownNewLook = null,
  isDark = false,
  refuses,
}: Page) {
  if (!existsSync(SCRIPT)) throw new Error("public/look.js is not there");
  const refuse = () => {
    throw new Error(`${refuses} is refused`);
  };
  const kept: Record<string, string | null> = {
    "jovi.look": saved,
    "jovi.background": savedBackground,
    "jovi.new-look-shown": shownNewLook,
  };
  const dataset: { look?: string; background?: string } = {};
  const html = {
    dataset,
    setAttribute(name: string, value: string) {
      if (name === "data-look") dataset.look = value;
      if (name === "data-background") dataset.background = value;
    },
  };
  const page: Record<string, unknown> = {
    document: { documentElement: html },
    location: { pathname: path },
    matchMedia: (query: string) => {
      if (refuses === "matchMedia") refuse();
      const asksDark = /^\(prefers-color-scheme:\s*dark\)$/.test(query);
      if (!asksDark) throw new Error(`The script asked "${query}"`);
      return { matches: isDark };
    },
  };
  Object.defineProperty(page, "localStorage", {
    get: () =>
      refuses === "localStorage"
        ? refuse()
        : {
            getItem(key: string) {
              if (key === refuses) refuse();
              return kept[key] ?? null;
            },
          },
  });
  page.window = page;
  page.self = page;
  runInNewContext(readFileSync(SCRIPT, "utf8"), page);
  return dataset;
}
