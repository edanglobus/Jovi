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

const countKey = (key: string) => `${key}.count`;
const chunkKey = (key: string, index: number) => `${key}.${index}`;

/** The storage shape supabase-js asks for (getItem, setItem, removeItem). */
export function createChunkedStorage(store: KeyValueStore) {
  async function count(key: string): Promise<number> {
    const value = Number(await store.getItemAsync(countKey(key)));
    return Number.isInteger(value) && value > 0 ? value : 0;
  }

  async function removeItem(key: string): Promise<void> {
    const total = await count(key);
    await store.deleteItemAsync(countKey(key));
    for (let index = 0; index < total; index += 1)
      await store.deleteItemAsync(chunkKey(key, index));
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const total = await count(key);
      if (total === 0) return null;
      const parts: string[] = [];
      for (let index = 0; index < total; index += 1) {
        const part = await store.getItemAsync(chunkKey(key, index));
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join("");
    },
    async setItem(key: string, value: string): Promise<void> {
      await removeItem(key);
      // Split by code point, never inside a surrogate pair (a lone half would not survive the store).
      const points = Array.from(value);
      const total = Math.max(1, Math.ceil(points.length / CHUNK_SIZE));
      for (let index = 0; index < total; index += 1) {
        const part = points.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE).join("");
        await store.setItemAsync(chunkKey(key, index), part);
      }
      // The count goes last, so a crash mid-save reads as "no session", never half of one.
      await store.setItemAsync(countKey(key), String(total));
    },
    removeItem,
  };
}
