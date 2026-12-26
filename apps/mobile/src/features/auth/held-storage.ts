// The saved session, read from the keychain once and then held. auth-js asks for it on every API call,
// and one read is about ten keychain reads in a row (chunked-storage.ts), each waiting for the one before.
// The session is in memory anyway while someone is signed in; the keychain still has the saved copy.
import type { DeviceStorage } from "./device-storage";

export function createHeldStorage(saved: DeviceStorage): DeviceStorage {
  const held = new Map<string, string>();
  /** One up when a save or remove starts and when it ends: a read that crossed one is not held. */
  let turns = 0;
  let running = 0;
  const turn = (key: string) => {
    turns += 1;
    held.delete(key);
  };

  /** Not held if it fails: then only the keychain knows what is there. */
  async function write(key: string, run: () => Promise<void>, after?: string): Promise<void> {
    running += 1;
    turn(key);
    try {
      await run();
    } finally {
      running -= 1;
      turn(key);
    }
    if (after !== undefined && running === 0) held.set(key, after);
  }

  return {
    async getItem(key) {
      const now = held.get(key);
      if (now !== undefined) return now;
      const before = turns;
      const value = await saved.getItem(key);
      // Nothing saved is asked again: a locked phone can answer that too.
      if (value !== null && running === 0 && before === turns) held.set(key, value);
      return value;
    },
    setItem: (key, value) => write(key, () => saved.setItem(key, value), value),
    removeItem: (key) => write(key, () => saved.removeItem(key)),
  };
}
