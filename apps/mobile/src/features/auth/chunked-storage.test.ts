import { describe, expect, it } from "vitest";
import { CHUNK_SIZE, createChunkedStorage, type KeyValueStore } from "./chunked-storage";

function memoryStore(): KeyValueStore & { keys: () => string[] } {
  const map = new Map<string, string>();
  return {
    keys: () => [...map.keys()].sort(),
    getItemAsync: async (key) => map.get(key) ?? null,
    setItemAsync: async (key, value) => {
      if (value.length > CHUNK_SIZE) throw new Error("too big for one key");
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
    expect(store.keys()).toEqual(["k.0", "k.count"]);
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
});
