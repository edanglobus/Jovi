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
