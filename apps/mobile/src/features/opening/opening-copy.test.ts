// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1030), the last saved day.
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  copyOf,
  createCopySaver,
  isToday,
  MAX_COPY,
  OPENING_COPY_KEY,
  openWithCopy,
} from "./opening-copy";

vi.mock("@jovi/shared", async (load) => {
  const { z } = await import("zod");
  const shared = await load<object>();
  // The board's own shape is the contract's matter; here it is a customer's name.
  return {
    ...shared,
    getBoard: { response: { schema: z.object({ customer: z.string() }).loose() } },
  };
});

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BOARD = ["board", "b1"];
const NOON = Date.parse("2027-01-02T17:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const zone = "America/New_York";

const clients: QueryClient[] = [];
const client = () => {
  const one = new QueryClient();
  clients.push(one);
  return one;
};
const phone = () => {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: async (key: string) => kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void kept.set(key, value),
    removeItem: async (key: string) => void kept.delete(key),
  };
};
/** A phone that saved this board at noon. */
async function saved(data: unknown = { customer: "Dana" }) {
  const storage = phone();
  const before = client();
  before.setQueryData(BOARD, data, { updatedAt: NOON });
  await createCopySaver(storage, () => true).save(before, ANN);
  return storage;
}
const open = async (
  storage: ReturnType<typeof phone>,
  { userId = ANN, now = NOON + HOUR, into = client(), isIn = true } = {},
) => {
  await openWithCopy(into, storage, { userId, now, timeZone: zone, isSignedIn: () => isIn });
  return into.getQueryState(BOARD);
};

afterEach(() => {
  for (const one of clients.splice(0)) one.clear();
});

describe("The last saved day", () => {
  it("Given a day saved earlier today, when the app opens, then it shows with the time it was read", async () => {
    expect(await open(await saved())).toMatchObject({
      data: { customer: "Dana" },
      dataUpdatedAt: NOON,
      status: "success",
    });
  });

  it("Given a fresh answer that came first, then it stays", async () => {
    const into = client();
    into.setQueryData(BOARD, { customer: "Fresh" });
    expect((await open(await saved(), { into }))?.data).toEqual({ customer: "Fresh" });
  });

  it("Given a person who left while it was read, then nothing of theirs goes back in memory", async () => {
    expect(await open(await saved(), { isIn: false })).toBeUndefined();
  });

  it("Given a business in another zone than the phone, then its own day counts", async () => {
    const data = { customer: "Dana", day: "2027-01-01", timeZone: "America/Los_Angeles" };
    expect(await open(await saved(data))).toBeUndefined();
    expect(await open(await saved({ ...data, day: "2027-01-02" }))).toBeDefined();
  });

  it("Given yesterday's day, then it does not show and leaves the phone", async () => {
    const storage = await saved();
    expect(await open(storage, { now: NOON + 13 * HOUR })).toBeUndefined();
    expect(storage.kept.size).toBe(0);
    expect(isToday(NOON, NOON - HOUR, zone)).toBe(false);
  });

  it("Given another person's day, then it does not show and leaves the phone", async () => {
    const storage = await saved();
    expect(await open(storage, { userId: OLIVE })).toBeUndefined();
    expect(storage.kept.size).toBe(0);
  });

  it("Given a day of an older app that no longer fits, or a broken one, then the app opens without it", async () => {
    expect(await open(await saved({ name: "Dana" }))).toBeUndefined();
    const broken = phone();
    broken.kept.set(OPENING_COPY_KEY, '{"userId":');
    expect(await open(broken)).toBeUndefined();
    const locked = {
      ...phone(),
      getItem: async () => {
        throw new Error("locked");
      },
    };
    expect(await open(locked)).toBeUndefined();
  });

  it("Given nothing was read, then the day saved before stays", async () => {
    const storage = await saved();
    const now = client();
    now.setQueryData(["customers"], { customer: "Dana" });
    expect(copyOf(now, ANN)).toBeNull();
    await createCopySaver(storage, () => true).save(now, ANN);
    expect(storage.kept.size).toBe(1);
  });

  it.each([
    ["a refusal", { refused: "forbidden" }],
    ["too much to keep", { customer: "D".repeat(MAX_COPY) }],
  ])("Given %s, then the day saved before goes, so it can't come back", async (_, data) => {
    const storage = await saved();
    const now = client();
    now.setQueryData(BOARD, data);
    await createCopySaver(storage, () => true).save(now, ANN);
    expect(storage.kept.size).toBe(0);
  });

  it("Given a log out, also while the day is being written, then nothing stays on the phone", async () => {
    const storage = phone();
    let isIn = true;
    const saver = createCopySaver(storage, () => isIn);
    const before = client();
    before.setQueryData(BOARD, { customer: "Dana" });
    await saver.save(before, ANN);
    expect(storage.kept.size).toBe(1);
    await saver.clear();
    expect(storage.kept.size).toBe(0);

    const slow = {
      ...storage,
      setItem: async (key: string, value: string) => {
        isIn = false;
        await storage.setItem(key, value);
      },
    };
    await createCopySaver(slow, () => isIn).save(before, ANN);
    expect(storage.kept.size).toBe(0);
  });
});
