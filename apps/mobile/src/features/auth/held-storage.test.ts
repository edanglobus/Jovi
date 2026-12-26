// Spec: agent-os/specs/2026-12-26-1745-app-speed, "The saved session"
import { describe, expect, it } from "vitest";
import { createChunkedStorage } from "./chunked-storage";
import { createHeldStorage } from "./held-storage";

const KEY = "sb-auth";

/** A keychain that counts its reads; `hold` stops reads or writes until it is let go. */
function keychain() {
  const map = new Map<string, string>();
  const state = { reads: 0, writesFail: false, gate: Promise.resolve() };
  return {
    map,
    state,
    getItemAsync: async (key: string) => {
      state.reads += 1;
      const value = map.get(key) ?? null;
      await state.gate;
      return value;
    },
    setItemAsync: async (key: string, value: string) => {
      if (state.writesFail) throw new Error("keychain");
      map.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      map.delete(key);
    },
  };
}

const session = "s".repeat(3000);

describe("the saved session on the phone", () => {
  it("Given a saved session, when ten calls ask for it one after another, then the keychain is read for the first only", async () => {
    const store = keychain();
    await createChunkedStorage(store).setItem(KEY, session);
    const storage = createHeldStorage(createChunkedStorage(store));
    await storage.getItem(KEY);
    const { reads } = store.state;

    for (let call = 0; call < 9; call += 1) expect(await storage.getItem(KEY)).toBe(session);

    expect(store.state.reads).toBe(reads);
  });

  it("Given a refreshed session, when it is saved, then the next call gets the new one and the keychain has it", async () => {
    const store = keychain();
    const storage = createHeldStorage(createChunkedStorage(store));
    await storage.setItem(KEY, "old");
    await storage.setItem(KEY, "new");

    expect(await storage.getItem(KEY)).toBe("new");
    expect(await createChunkedStorage(store).getItem(KEY)).toBe("new");
  });

  it("Given a sign out, when the session is asked for, then there is none", async () => {
    const store = keychain();
    const storage = createHeldStorage(createChunkedStorage(store));
    await storage.setItem(KEY, session);
    await storage.removeItem(KEY);

    expect(await storage.getItem(KEY)).toBeNull();
    expect([...store.map.keys()]).toEqual([]);
  });

  it("Given a read on its way, when the person signs out before it ends, then that session is not held", async () => {
    const store = keychain();
    await createChunkedStorage(store).setItem(KEY, session);
    const storage = createHeldStorage(createChunkedStorage(store));
    let letGo: () => void = () => undefined;
    store.state.gate = new Promise<void>((resolve) => {
      letGo = resolve;
    });
    const early = storage.getItem(KEY);
    const out = storage.removeItem(KEY);
    letGo();
    await Promise.all([early, out]);

    expect(await storage.getItem(KEY)).toBeNull();
  });

  it("Given a sign out on its way, when a call reads the session before it ends, then that session is not held", async () => {
    const saved = new Map([[KEY, session]]);
    let removed: () => void = () => undefined;
    const storage = createHeldStorage({
      getItem: async (key) => saved.get(key) ?? null,
      setItem: async () => undefined,
      removeItem: (key) =>
        new Promise((resolve) => {
          removed = () => {
            saved.delete(key);
            resolve();
          };
        }),
    });
    const out = storage.removeItem(KEY);
    await storage.getItem(KEY);
    removed();
    await out;

    expect(await storage.getItem(KEY)).toBeNull();
  });

  it("Given a save the keychain refuses, when the session is asked for, then it is what the keychain has", async () => {
    const store = keychain();
    const storage = createHeldStorage(createChunkedStorage(store));
    await storage.setItem(KEY, "old");
    store.state.writesFail = true;
    await expect(storage.setItem(KEY, "new")).rejects.toThrow("keychain");

    expect(await storage.getItem(KEY)).toBe("old");
  });

  it("Given nothing saved, when it is asked twice, then the keychain is asked both times", async () => {
    const store = keychain();
    const storage = createHeldStorage(createChunkedStorage(store));
    await storage.getItem(KEY);
    const { reads } = store.state;
    await storage.getItem(KEY);

    expect(store.state.reads).toBeGreaterThan(reads);
  });
});
