// Sizes by hand for the street on Today (B673): happy-dom has no layout, so every box is 0 there.
// Knows `<main>`, the header, its title and line, and its buttons. Never shipped.
import { drawScene, type Look, type Scene } from "@jovi/shared";
import { vi } from "vitest";
import { stubWindowWidth } from "./match-media.fake";

/** Where `<main>` starts beside the sidebar, so a place on the page is not a place in `<main>`. */
const SIDEBAR = 240;
const PADDING = 20;

/** All in px from the start of `<main>`. */
export interface Sizes {
  /** The width of `<main>`. Under 600 the window is a phone's, with no sidebar. */
  page: number;
  /** Where the words of the title and of the line under it end. */
  titleEnd: number;
  lineEnd: number;
  /** Where New job starts. */
  buttonsStart: number;
}

export const WIDE: Sizes = { page: 1200, titleEnd: 300, lineEnd: 250, buttonsStart: 1010 };

/** Undo with `vi.restoreAllMocks` and `vi.unstubAllGlobals`. */
export function stubStreetLayout(start: Partial<Sizes> = {}, isDark = false) {
  let sizes: Sizes = { ...WIDE, ...start };
  const left = () => (sizes.page < 600 ? 0 : SIDEBAR);
  const box = (from: number, to: number, top: number, bottom: number) =>
    new DOMRect(left() + from, top, to - from, bottom - top);
  const screen = stubWindowWidth(sizes.page + left(), isDark);

  function boxOf(one: Element): DOMRect {
    const { page, buttonsStart } = sizes;
    const has = (selector: string) => one.matches(selector) || one.querySelector(selector) !== null;
    if (one.matches("main")) return box(0, page, 0, 900);
    // The boxes of the title and line are wider than their words, as on the real page.
    if (one.matches("h1")) return box(PADDING, buttonsStart - 16, 20, 60);
    if (one.matches("header p")) return box(PADDING, buttonsStart - 16, 64, 84);
    if (one.closest("header") && has("button") && !has("h1")) {
      return box(buttonsStart, page - PADDING, 20, 64);
    }
    if (one.matches("header")) return box(PADDING, page - PADDING, 20, 88);
    if (has("header")) return box(PADDING, page - PADDING, 20, 900);
    return new DOMRect(0, 0, 0, 0);
  }
  function boxOfWords(range: Range): DOMRect {
    const text = range.toString();
    const holds = (selector: string) => {
      const words = document.querySelector(selector)?.textContent;
      return Boolean(words && text.includes(words));
    };
    const ends = [
      ...(holds("header h1") ? [sizes.titleEnd] : []),
      ...(holds("header p") ? [sizes.lineEnd] : []),
    ];
    return ends.length > 0 ? box(PADDING, Math.max(...ends), 20, 84) : new DOMRect(0, 0, 0, 0);
  }

  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return boxOf(this);
  });
  vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range) {
    return boxOfWords(this);
  });
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (this: Range) {
    return [boxOfWords(this)] as unknown as DOMRectList;
  });
  for (const name of ["offsetWidth", "clientWidth"] as const) {
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (this: HTMLElement) {
      return boxOf(this).width;
    });
  }

  const watching = new Map<ResizeObserver, { tell: ResizeObserverCallback; seen: Set<Element> }>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(tell: ResizeObserverCallback) {
        watching.set(this, { tell, seen: new Set() });
      }
      observe(one: Element) {
        watching.get(this)?.seen.add(one);
      }
      unobserve(one: Element) {
        watching.get(this)?.seen.delete(one);
      }
      disconnect() {
        watching.get(this)?.seen.clear();
      }
    },
  );

  return {
    /** The sizes change, and whoever watches a box hears it. */
    change(next: Partial<Sizes>) {
      sizes = { ...sizes, ...next };
      screen.resize(sizes.page + left());
      for (const [observer, { tell, seen }] of watching) {
        if (seen.size === 0) continue;
        const entries = [...seen].map((target) => ({ target, contentRect: boxOf(target) }));
        tell(entries as unknown as ResizeObserverEntry[], observer);
      }
    },
  };
}

const filesIn = (scope: Element, name: RegExp) =>
  [...scope.outerHTML.matchAll(name)].map(([, file]) => file);

/** What of the street is drawn here, by its files: "sky-morning", "houses-morning". */
export const streetIn = (scope: Element = document.body) =>
  filesIn(scope, /street-((?:sky|houses)-(?:morning|evening|night))\.svg/g).sort();

/** Every picture of the mascot here, by its pose. */
export const mascotsIn = (scope: Element = document.body) =>
  filesIn(scope, /mascot-([a-z-]+)\.webp/g);

/** The scenes drawn here (B781), as they are in the page: one drawing each. */
export const scenesIn = (scope: Element = document.body) =>
  [...scope.querySelectorAll<HTMLImageElement>('img[src^="data:image/svg+xml,"]')].map((one) =>
    decodeURIComponent(one.src.slice("data:image/svg+xml,".length)),
  );

/** The web's large drawing of this scene. */
export const wideScene = (scene: Scene, look: Look, share: number, hasMascot: boolean) =>
  drawScene({ scene, size: "wide", look, share, hasMascot });
