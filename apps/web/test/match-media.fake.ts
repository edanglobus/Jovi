// A window whose width a test sets (B402): happy-dom's own `matchMedia` never reports a change
// here. Answers `min-width` and `max-width` in px, and tells the listeners when an answer turns.
import { vi } from "vitest";

/** Whether every width part of the query holds at this width. */
function holds(query: string, width: number) {
  const parts = [...query.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)];
  if (parts.length === 0) throw new Error(`The fake matchMedia can't read "${query}"`);
  return parts.every(([, side, px]) =>
    side === "min" ? width >= Number(px) : width <= Number(px),
  );
}

/** Stubs `matchMedia` (undo with `vi.unstubAllGlobals`). `resize` moves the window's edge. */
export function stubWindowWidth(start: number) {
  let width = start;
  const lists: { target: EventTarget; query: string }[] = [];
  vi.stubGlobal("matchMedia", (query: string) => {
    const target = new EventTarget();
    lists.push({ target, query });
    return Object.defineProperties(target, {
      media: { value: query },
      matches: { get: () => holds(query, width) },
    });
  });
  return {
    resize(next: number) {
      const before = width;
      width = next;
      for (const { target, query } of lists) {
        const matches = holds(query, next);
        if (matches === holds(query, before)) continue;
        target.dispatchEvent(Object.assign(new Event("change"), { matches, media: query }));
      }
    },
  };
}
