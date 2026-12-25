// Session storage on phones. Supabase saves the whole session as one JSON string, often over the
// 2048 bytes a secure-store value may hold, so it is split into numbered keys.
/** The parts of expo-secure-store we use, so tests pass an in-memory map. */
export interface KeyValueStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/**
 * Code points per key. The 2048 limit is in bytes and a UTF-8 character takes up to 4 (a name in
 * the session's user data), so 500 characters always fit.
 */
export const CHUNK_SIZE = 500;

// A value has two places and a pointer that says which one holds it, so a save never touches the
// value in use: `k.count` = `3` is `k.0` to `k.2` (as older builds saved it), `b.3` is `k.b.0` to `k.b.2`.
type Place = "" | "b.";

const pointerKey = (key: string) => `${key}.count`;
const pieceKey = (key: string, place: Place, index: number) => `${key}.${place}${index}`;

function parsePointer(pointer: string | null): { place: Place; count: number } | null {
  const [, place, count] = /^(b\.)?([1-9]\d*)$/.exec(pointer ?? "") ?? [];
  return count ? { place: place ? "b." : "", count: Number(count) } : null;
}

/** The storage shape auth-js asks for (getItem, setItem, removeItem). */
export function createChunkedStorage(store: KeyValueStore) {
  const readPointer = (key: string) => store.getItemAsync(pointerKey(key));

  /**
   * Looks for the pieces, as a killed save left no count. From the last to the first, so what
   * another kill leaves still starts at 0. `count` finds pieces after a missing one.
   */
  async function empty(key: string, place: Place, count = 0): Promise<void> {
    let end = 0;
    while ((await store.getItemAsync(pieceKey(key, place, end))) !== null) end += 1;
    for (let index = Math.max(end, count) - 1; index >= 0; index -= 1)
      await store.deleteItemAsync(pieceKey(key, place, index));
  }

  async function readPieces(key: string, pointer: string | null): Promise<string | null> {
    const held = parsePointer(pointer);
    if (!held) return null;
    const parts: string[] = [];
    for (let index = 0; index < held.count; index += 1) {
      const part = await store.getItemAsync(pieceKey(key, held.place, index));
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join("");
  }

  const lastTurn = new Map<string, Promise<void>>();

  /** One save or remove of a key at a time: two at once would mix their pieces in one place. */
  function inTurn(key: string, run: () => Promise<void>): Promise<void> {
    const turn = (lastTurn.get(key) ?? Promise.resolve()).then(run, run);
    lastTurn.set(key, turn);
    return turn;
  }

  async function save(key: string, value: string): Promise<void> {
    const held = parsePointer(await readPointer(key));
    const next: Place = held?.place === "" ? "b." : "";
    await empty(key, next);
    // Split by code point, never inside a surrogate pair (a lone half would not survive the store).
    const points = Array.from(value);
    const total = Math.max(1, Math.ceil(points.length / CHUNK_SIZE));
    for (let index = 0; index < total; index += 1) {
      const part = points.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE).join("");
      await store.setItemAsync(pieceKey(key, next, index), part);
    }
    // One write of one key: before it the old value is read, after it the new one.
    await store.setItemAsync(pointerKey(key), `${next}${total}`);
    try {
      await empty(key, next === "" ? "b." : "", held?.count);
    } catch {
      // The new value is saved; the next save or remove deletes what is left.
    }
  }

  async function remove(key: string): Promise<void> {
    const held = parsePointer(await readPointer(key));
    await store.deleteItemAsync(pointerKey(key));
    for (const place of ["", "b."] as const)
      await empty(key, place, held?.place === place ? held.count : 0);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      let pointer = await readPointer(key);
      for (;;) {
        const value = await readPieces(key, pointer);
        const after = await readPointer(key);
        if (after === pointer) return value;
        // A save ended while the pieces were read: they can be a mix.
        pointer = after;
      }
    },
    setItem: (key: string, value: string) => inTurn(key, () => save(key, value)),
    removeItem: (key: string) => inTurn(key, () => remove(key)),
  };
}
