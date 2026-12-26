import { describe, expect, it } from "vitest";
import { CHUNK_SIZE, createChunkedStorage, type KeyValueStore } from "./chunked-storage";

function memoryStore(): KeyValueStore & { keys: () => string[] } {
  const map = new Map<string, string>();
  return {
    keys: () => [...map.keys()].sort(),
    getItemAsync: async (key) => map.get(key) ?? null,
    setItemAsync: async (key, value) => {
      if (Array.from(value).length > CHUNK_SIZE) throw new Error("too big for one key");
      map.set(key, value);
    },
    deleteItemAsync: async (key) => {
      map.delete(key);
    },
  };
}

describe("chunked secure storage", () => {
  it("Given a session bigger than one secure-store value, when it is saved and read, then it comes back whole", async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    const big = "x".repeat(CHUNK_SIZE * 2 + 10);
    await storage.setItem("sb-auth", big);
    expect(await storage.getItem("sb-auth")).toBe(big);
    expect(store.keys()).toEqual(["sb-auth.0", "sb-auth.1", "sb-auth.2", "sb-auth.count"]);
  });

  it("Given a smaller value saved over a bigger one, when it is saved, then no old chunks are left", async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem("k", "y".repeat(CHUNK_SIZE * 3));
    await storage.setItem("k", "short");
    expect(await storage.getItem("k")).toBe("short");
    expect(store.keys()).toEqual(["k.b.0", "k.count"]);
  });

  it("Given a removed value, when it is read, then it is null and no chunks are left", async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem("k", "y".repeat(CHUNK_SIZE + 1));
    await storage.removeItem("k");
    expect(await storage.getItem("k")).toBeNull();
    expect(store.keys()).toEqual([]);
  });

  it("Given a missing chunk, when the value is read, then it is null (never half a session)", async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store);
    await storage.setItem("k", "y".repeat(CHUNK_SIZE + 1));
    await store.deleteItemAsync("k.1");
    expect(await storage.getItem("k")).toBeNull();
  });

  it("Given a session with multi-byte characters, when it is saved, then every chunk stays under 2048 bytes", async () => {
    const sizes: number[] = [];
    const store = memoryStore();
    const storage = createChunkedStorage({
      ...store,
      setItemAsync: async (key, value) => {
        sizes.push(new TextEncoder().encode(value).length);
        await store.setItemAsync(key, value);
      },
    });
    const value = "🔑".repeat(1000);
    await storage.setItem("k", value);
    expect(await storage.getItem("k")).toBe(value);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2048);
    // No chunk ends or starts inside a surrogate pair.
    expect(store.keys().filter((key) => !key.endsWith("count")).length).toBe(2);
  });
});

// Spec: agent-os/specs/2026-12-24-0912-phone-safe-saves, "Saving" and "Signing out".

/** A value of `pieces` full pieces and a few characters more. */
const text = (char: string, pieces: number) => char.repeat(CHUNK_SIZE * pieces + 10);

type Kept = Map<string, string>;

function storeOn(map: Kept): KeyValueStore {
  return {
    getItemAsync: async (key) => map.get(key) ?? null,
    setItemAsync: async (key, value) => {
      map.set(key, value);
    },
    deleteItemAsync: async (key) => {
      map.delete(key);
    },
  };
}

/** The same keys, but the app is killed after `steps` writes and deletes. */
function killedAfter(map: Kept, steps: number) {
  const store = storeOn(map);
  let done = 0;
  const step = () => {
    if (done === steps) throw new Error("killed");
    done += 1;
  };
  return createChunkedStorage({
    getItemAsync: store.getItemAsync,
    setItemAsync: async (key, value) => {
      step();
      await store.setItemAsync(key, value);
    },
    deleteItemAsync: async (key) => {
      step();
      await store.deleteItemAsync(key);
    },
  });
}

/** What a new storage on the same keys reads: the app after its next start. */
const readAgain = (map: Kept) => createChunkedStorage(storeOn(map)).getItem("k");

async function saved(...values: string[]): Promise<Kept> {
  const map: Kept = new Map();
  const storage = createChunkedStorage(storeOn(map));
  for (const value of values) await storage.setItem("k", value);
  return map;
}

/** How many writes and deletes `act` takes when nothing stops it. */
async function stepsOf(from: Kept, act: "remove" | { save: string }): Promise<number> {
  const map = new Map(from);
  let steps = 0;
  const store = storeOn(map);
  const storage = createChunkedStorage({
    getItemAsync: store.getItemAsync,
    setItemAsync: async (key, value) => {
      steps += 1;
      await store.setItemAsync(key, value);
    },
    deleteItemAsync: async (key) => {
      steps += 1;
      await store.deleteItemAsync(key);
    },
  });
  await (act === "remove" ? storage.removeItem("k") : storage.setItem("k", act.save));
  return steps;
}

/** `act` on a copy of `from`, killed after each step in turn (also before the first and not at all). */
async function killedAtEveryStep(from: Kept, act: "remove" | { save: string }): Promise<Kept[]> {
  const total = await stepsOf(from, act);
  const after: Kept[] = [];
  for (let steps = 0; steps <= total; steps += 1) {
    const map = new Map(from);
    const storage = killedAfter(map, steps);
    await (act === "remove" ? storage.removeItem("k") : storage.setItem("k", act.save)).catch(
      () => undefined,
    );
    after.push(map);
  }
  return after;
}

/** A read in one word, so a failure says at which step what came back. */
const named = (read: string | null, values: Record<string, string>) =>
  read === null
    ? "null"
    : (Object.keys(values).find((name) => values[name] === read) ?? "a mix or a part");

async function readsAfterKills(from: Kept, next: string, values: Record<string, string>) {
  const reads: string[] = [];
  for (const map of await killedAtEveryStep(from, { save: next })) {
    reads.push(named(await readAgain(map), values));
  }
  return reads;
}

/** The keys a value needs and no other: its pointer and the pieces of the place it points to. */
function neededKeys(map: Kept, value: string): string[] {
  const place = map.get("k.count")?.startsWith("b.") ? "k.b" : "k";
  const pieces = Math.ceil(value.length / CHUNK_SIZE);
  return [...Array.from({ length: pieces }, (_, i) => `${place}.${i}`), "k.count"].sort();
}
const keysOf = (map: Kept) => [...map.keys()].sort();

/** A value as a build before this one saved it. */
const olderBuild = (value: string): Kept =>
  new Map([
    ["k.count", "3"],
    ["k.0", value.slice(0, CHUNK_SIZE)],
    ["k.1", value.slice(CHUNK_SIZE, CHUNK_SIZE * 2)],
    ["k.2", value.slice(CHUNK_SIZE * 2)],
  ]);

describe("saving", () => {
  it("Given a saved value, when the app is killed after any one step of saving a longer or a shorter one, then a read gives the whole old or the whole new value, at every step", async () => {
    const old = text("o", 2);

    for (const next of [text("n", 4), text("n", 0)]) {
      const reads = await readsAfterKills(await saved(old), next, { old, new: next });

      expect(reads.filter((read) => read !== "old" && read !== "new")).toEqual([]);
      expect([reads[0], reads.at(-1)]).toEqual(["old", "new"]);
    }
  });

  it("Given a value on the second place, when the app is killed after any one step of the next save, then a read gives the whole old or the whole new value", async () => {
    const old = text("o", 2);
    const from = await saved(text("f", 3), old);

    for (const next of [text("n", 4), text("n", 0)]) {
      const reads = await readsAfterKills(from, next, { old, new: next });

      expect(reads.filter((read) => read !== "old" && read !== "new")).toEqual([]);
      expect([reads[0], reads.at(-1)]).toEqual(["old", "new"]);
    }
    expect(from.get("k.count")).toBe("b.3");
  });

  it("Given nothing saved yet, when the app is killed after any one step of the first save, then a read gives null or the whole new value", async () => {
    const next = text("n", 2);

    const reads = await readsAfterKills(new Map(), next, { new: next });

    expect(reads.filter((read) => read !== "null" && read !== "new")).toEqual([]);
    expect([reads[0], reads.at(-1)]).toEqual(["null", "new"]);
  });

  it("Given a value saved by an older build (`k.count` = `3`, `k.0` to `k.2`), when it is read, then it comes back whole", async () => {
    const old = text("o", 2);

    const read = await readAgain(olderBuild(old));

    expect(read).toBe(old);
  });

  it("Given a value saved by an older build, when a new one is saved over it, then the new one is read and no old piece is left", async () => {
    const map = olderBuild(text("o", 2));

    await createChunkedStorage(storeOn(map)).setItem("k", "short");

    expect(await readAgain(map)).toBe("short");
    expect(keysOf(map)).toEqual(["k.b.0", "k.count"]);
  });

  it("Given a save killed at any step, when a value is saved again, then only that value's pieces and its pointer are left", async () => {
    const starts = [new Map<string, string>(), await saved(text("o", 3))];
    starts.push(await saved(text("f", 1), text("o", 3)));
    const again = "short";

    for (const from of starts) {
      for (const map of await killedAtEveryStep(from, { save: text("n", 4) })) {
        await createChunkedStorage(storeOn(map)).setItem("k", again);

        expect(await readAgain(map)).toBe(again);
        expect(keysOf(map)).toEqual(neededKeys(map, again));
      }
    }
  });

  it("Given a piece or the pointer that can't be written, when a value is saved, then the save rejects and the old value is read", async () => {
    const old = text("o", 2);
    const next = text("n", 3);

    for (const from of [await saved(old), await saved(text("f", 1), old)]) {
      // Four pieces and the pointer: each write fails once.
      for (let failing = 1; failing <= 5; failing += 1) {
        const map = new Map(from);
        const store = storeOn(map);
        let writes = 0;
        const storage = createChunkedStorage({
          ...store,
          setItemAsync: async (key, value) => {
            writes += 1;
            if (writes === failing) throw new Error("locked");
            await store.setItemAsync(key, value);
          },
        });

        await expect(storage.setItem("k", next)).rejects.toThrow("locked");

        expect(named(await readAgain(map), { old, new: next })).toBe("old");
      }
    }
  });

  it("Given the new value is saved but an old piece can't be deleted, then the save resolves, the new value is read, and the next save leaves no old piece", async () => {
    const map = await saved(text("o", 2));
    const stuck = new Set(keysOf(map).filter((key) => key !== "k.count"));
    const store = storeOn(map);
    const storage = createChunkedStorage({
      ...store,
      deleteItemAsync: async (key) => {
        if (stuck.has(key)) throw new Error("locked");
        await store.deleteItemAsync(key);
      },
    });
    const next = text("n", 1);

    await expect(storage.setItem("k", next)).resolves.toBeUndefined();

    expect(await readAgain(map)).toBe(next);
    stuck.clear();
    await storage.setItem("k", "short");
    expect(await readAgain(map)).toBe("short");
    expect(keysOf(map)).toEqual(neededKeys(map, "short"));
  });

  it("Given a save that ends while a read is half way, then the read gives the old or the new value, never null or a mix", async () => {
    const old = text("o", 2);

    for (const from of [await saved(old), await saved(text("f", 1), old)]) {
      for (const next of [text("n", 4), text("n", 0), text("n", 2)]) {
        let isSaved = true;
        // The save runs whole before the read's first, second, ... look at the store.
        for (let turn = 1; isSaved; turn += 1) {
          const map = new Map(from);
          const store = storeOn(map);
          let looks = 0;
          isSaved = false;
          const reader = createChunkedStorage({
            ...store,
            getItemAsync: async (key) => {
              looks += 1;
              if (looks === turn) {
                isSaved = true;
                await createChunkedStorage(store).setItem("k", next);
              }
              return store.getItemAsync(key);
            },
          });

          const read = named(await reader.getItem("k"), { old, new: next });

          expect(["old", "new"]).toContain(read);
        }
      }
    }
  });

  it("Given a value of 4-byte characters saved twice, then every key, the pointer too, stays under 2048 bytes", async () => {
    const sizes: number[] = [];
    const map: Kept = new Map();
    const store = storeOn(map);
    const storage = createChunkedStorage({
      ...store,
      setItemAsync: async (key, value) => {
        sizes.push(new TextEncoder().encode(value).length);
        await store.setItemAsync(key, value);
      },
    });
    const value = "🔑".repeat(1200);

    await storage.setItem("k", value);
    await storage.setItem("k", value);

    expect(await storage.getItem("k")).toBe(value);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2048);
  });

  it("Given a pointer that is not a count, or a missing piece, when the value is read, then it is null", async () => {
    const pieces: [string, string][] = [
      ["k.0", "a"],
      ["k.b.0", "a"],
    ];
    const pointers = ["", "0", "-1", "1.5", "x", "b.", "b.0", "b.x", "c.1", "2", "b.2"];

    const reads = await Promise.all(
      pointers.map((pointer) => readAgain(new Map([...pieces, ["k.count", pointer]]))),
    );

    expect(reads).toEqual(pointers.map(() => null));
  });
});

describe("overlapping saves", () => {
  it("Given two saves and a remove started together, then they run in turn, also after one that fails", async () => {
    const map: Kept = new Map();
    const store = storeOn(map);
    let isFull = false;
    const storage = createChunkedStorage({
      ...store,
      setItemAsync: async (key, value) => {
        if (isFull) throw new Error("full");
        await store.setItemAsync(key, value);
      },
    });
    const last = text("n", 2);

    await Promise.all([storage.setItem("k", text("o", 3)), storage.setItem("k", last)]);
    const read = await storage.getItem("k");
    const keys = keysOf(map);
    isFull = true;
    const failed = storage.setItem("k", text("f", 1));
    const removed = storage.removeItem("k");

    await expect(failed).rejects.toThrow("full");
    await removed;
    expect(read).toBe(last);
    expect(keys).toEqual(keysOf(await saved(text("o", 3), last)));
    expect(keysOf(map)).toEqual([]);
  });
});

describe("signing out", () => {
  it("Given a value saved once or twice, when it is removed, then no key is left", async () => {
    for (const map of [await saved(text("o", 2)), await saved(text("f", 3), text("o", 1))]) {
      await createChunkedStorage(storeOn(map)).removeItem("k");

      expect(keysOf(map)).toEqual([]);
    }
  });

  it("Given a save killed at any step, when the value is removed, then no key is left, also when it was the first save", async () => {
    const starts = [new Map<string, string>(), await saved(text("o", 2))];
    starts.push(await saved(text("f", 3), text("o", 1)));

    for (const from of starts) {
      for (const map of await killedAtEveryStep(from, { save: text("n", 3) })) {
        await createChunkedStorage(storeOn(map)).removeItem("k");

        expect(keysOf(map)).toEqual([]);
      }
    }
  });

  it("Given a remove killed at any step, then a read gives null or the whole value, and a second remove leaves no key", async () => {
    const value = text("o", 2);

    for (const from of [await saved(value), await saved(text("f", 3), value)]) {
      for (const map of await killedAtEveryStep(from, "remove")) {
        const read = named(await readAgain(map), { whole: value });

        await createChunkedStorage(storeOn(map)).removeItem("k");

        expect(["null", "whole"]).toContain(read);
        expect(keysOf(map)).toEqual([]);
      }
    }
  });
});
