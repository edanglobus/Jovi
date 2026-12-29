// A window whose width a test sets (B402), on a computer set to light or dark (B672): happy-dom's own
// `matchMedia` never reports a change here. Answers `min-width` and `max-width` in px, `min-height` for a window of 768, and
// `prefers-color-scheme`, and tells the listeners when an answer turns.
import { vi } from "vitest";

interface Screen {
  width: number;
  isDark: boolean;
}

const HEIGHT = 768;

/** Whether every part of the query holds on this screen. */
function holds(query: string, { width, isDark }: Screen) {
  const widths = [...query.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)].map(([, side, px]) =>
    side === "min" ? width >= Number(px) : width <= Number(px),
  );
  const looks = [...query.matchAll(/\(prefers-color-scheme:\s*(dark|light)\)/g)].map(
    ([, look]) => (look === "dark") === isDark,
  );
  const heights = [...query.matchAll(/\(min-height:\s*([\d.]+)px\)/g)].map(
    ([, px]) => HEIGHT >= Number(px),
  );
  const parts = [...widths, ...heights, ...looks];
  if (parts.length === 0) throw new Error(`The fake matchMedia can't read "${query}"`);
  return parts.every(Boolean);
}

/**
 * Stubs `matchMedia` (undo with `vi.unstubAllGlobals`). `resize` moves the window's edge, `turnDark`
 * sets the computer to dark or light.
 */
export function stubWindowWidth(start: number, isDark = false) {
  let screen: Screen = { width: start, isDark };
  const lists: { target: EventTarget; query: string }[] = [];
  vi.stubGlobal("matchMedia", (query: string) => {
    const target = new EventTarget();
    lists.push({ target, query });
    return Object.defineProperties(target, {
      media: { value: query },
      matches: { get: () => holds(query, screen) },
    });
  });
  const change = (next: Screen) => {
    const before = screen;
    screen = next;
    for (const { target, query } of lists) {
      const matches = holds(query, next);
      if (matches === holds(query, before)) continue;
      target.dispatchEvent(Object.assign(new Event("change"), { matches, media: query }));
    }
  };
  return {
    resize: (width: number) => change({ ...screen, width }),
    turnDark: (isDarkNow: boolean) => change({ ...screen, isDark: isDarkNow }),
  };
}
