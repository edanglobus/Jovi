// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B925): the hint that a job can be swiped, said once on this phone.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, settle, start } from "../../../test/screen.fake";
import { useSwipeHint } from "./hooks/use-swipe-hint";

const phone = vi.hoisted(() => ({ kept: new Map<string, string>(), isBroken: false }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("../auth", () => ({
  deviceStorage: {
    getItem: async (key: string) => {
      if (phone.isBroken) throw new Error("locked");
      return phone.kept.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => void phone.kept.set(key, value),
  },
}));

async function hintOf(isShown = true) {
  const held: { hint?: ReturnType<typeof useSwipeHint> } = {};
  await open(() => {
    held.hint = useSwipeHint("day.swipeHint", isShown);
    return null;
  });
  await settle();
  return held;
}

beforeEach(async () => {
  phone.kept.clear();
  phone.isBroken = false;
  await start("2026-12-22T15:41:00.000Z");
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the swipe hint", () => {
  it("Given the first time, then the job opens by itself and the line shows; next time only the line", async () => {
    const first = await hintOf();
    expect(first.hint).toMatchObject({
      words: "Swipe a job to call or change it",
      isPeeking: true,
    });
    await leave();
    expect((await hintOf()).hint).toMatchObject({ isPeeking: false });
  });

  it("Given the job closed again, then a job that takes its place doesn't open too, and the line stays", async () => {
    const held = await hintOf();
    await vi.advanceTimersByTimeAsync(3_000);
    await settle();
    expect(held.hint).toMatchObject({ isPeeking: false });
  });

  it("Given Got it or a swipe, then it goes and never comes back", async () => {
    const held = await hintOf();
    held.hint?.onDone();
    await settle();
    expect(held.hint).toBeNull();
    await leave();
    expect((await hintOf()).hint).toBeNull();
  });

  it("Given no job to swipe, then nothing is said and it still waits for the first one", async () => {
    expect((await hintOf(false)).hint).toBeNull();
    await leave();
    expect((await hintOf()).hint?.isPeeking).toBe(true);
  });

  it("Given a phone that can't keep it, then nothing is said, so it never comes back each time", async () => {
    phone.isBroken = true;
    expect((await hintOf()).hint).toBeNull();
  });
});
