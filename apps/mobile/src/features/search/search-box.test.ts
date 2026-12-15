// B153 acceptance, phone side: the Jobs tab search box waits for typing to stop (product spec
// F10: 250 ms) and sends `q` only from 2 characters, as customers.
// Spec: agent-os/specs/2026-12-15-1025-search-extras
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSearchBox, SEARCH_TYPING_WAIT_MS } from "./search-box";

describe("Jobs tab search box", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("given typing in the search box, when 250 ms pass with no more typing, then the list asks with `q`; under 2 characters it asks without `q`", () => {
    const onQuery = vi.fn();
    const box = createSearchBox({ onQuery });

    box.type("ro");
    vi.advanceTimersByTime(200);
    box.type("ross ");
    vi.advanceTimersByTime(249);
    const beforeWait = onQuery.mock.calls.length;
    vi.advanceTimersByTime(1);
    box.type("r");
    vi.advanceTimersByTime(250);

    expect(SEARCH_TYPING_WAIT_MS).toBe(250);
    expect(beforeWait).toBe(0);
    expect(onQuery.mock.calls).toEqual([["ross"], [undefined]]);
  });
});
