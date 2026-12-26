// Spec: agent-os/specs/2026-12-24-0912-phone-safe-saves, "Saved closes (money)". The list of closes is one
// JSON text in this storage (tech-job's close-outbox, which this feature may not import).
import { describe, expect, it } from "vitest";
import { CHUNK_SIZE, createChunkedStorage, type KeyValueStore } from "./chunked-storage";

const KEY = "jovi.actionQueue.tech";

const close = (n: number) => ({
  kind: "close",
  key: `close-${n}`,
  amountCents: 10_000 + n,
  note: "n".repeat(CHUNK_SIZE),
});

/** A store on `map` where the app is killed after `steps` writes and deletes. */
function killedAfter(map: Map<string, string>, steps: number) {
  let done = 0;
  const step = () => {
    if (done === steps) throw new Error("killed");
    done += 1;
  };
  const store: KeyValueStore = {
    getItemAsync: async (key) => map.get(key) ?? null,
    setItemAsync: async (key, value) => {
      step();
      map.set(key, value);
    },
    deleteItemAsync: async (key) => {
      step();
      map.delete(key);
    },
  };
  return createChunkedStorage(store);
}

describe("saved closes", () => {
  it("Given two closes that wait on the phone, when the app is killed at any step of saving a third, then the list opens with the two or the three", async () => {
    const two = [close(1), close(2)];
    const three = [...two, close(3)];
    const opened: (string[] | null)[] = [];
    let isKilled = true;

    for (let steps = 0; isKilled; steps += 1) {
      const map = new Map<string, string>();
      await killedAfter(map, Number.POSITIVE_INFINITY).setItem(KEY, JSON.stringify(two));
      isKilled = await killedAfter(map, steps)
        .setItem(KEY, JSON.stringify(three))
        .then(
          () => false,
          () => true,
        );
      // A save that resolves past a failed last step was still stopped there.
      const text = await killedAfter(map, 0).getItem(KEY);
      opened.push(text === null ? null : JSON.parse(text).map((one: { key: string }) => one.key));
    }

    const keys = (list: { key: string }[]) => JSON.stringify(list.map((one) => one.key));
    const wrong = opened.filter((list) => ![keys(two), keys(three)].includes(JSON.stringify(list)));
    expect(wrong).toEqual([]);
    expect(JSON.stringify(opened.at(-1))).toBe(keys(three));
  });
});
