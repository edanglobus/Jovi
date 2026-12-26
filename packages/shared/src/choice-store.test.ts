// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, Background). Each app's own stores are
// tested in its appearance feature.
import { describe, expect, it, vi } from "vitest";
import { createChoiceStore } from "./choice-store";

const COLORS = ["red", "blue"] as const;
type Color = (typeof COLORS)[number];
const colorOf = (saved: string | null): Color => COLORS.find((color) => color === saved) ?? "red";

const refuse = () => {
  throw new Error("No storage here");
};

function memory() {
  const words = new Map<string, string>();
  return {
    getItem: (key: string) => words.get(key) ?? null,
    setItem: (key: string, value: string) => void words.set(key, value),
  };
}

describe("a saved choice", () => {
  it("Given a pick, then it is on at once, those who listen hear it, and the next start has it", () => {
    const storage = memory();
    const store = createChoiceStore(storage, "color", colorOf);
    const heard = vi.fn();
    const stop = store.subscribe(heard);

    store.pick("blue");
    stop();
    store.pick("blue");

    expect(heard).toHaveBeenCalledTimes(1);
    expect(store.choice()).toBe("blue");
    expect(createChoiceStore(storage, "color", colorOf).choice()).toBe("blue");
  });

  it("Given a word this version does not know, then it is the default", () => {
    const storage = memory();
    storage.setItem("color", "plaid");

    expect(createChoiceStore(storage, "color", colorOf).choice()).toBe("red");
  });

  it("Given a storage that refuses, then a pick holds until the app closes and nothing breaks", () => {
    const store = createChoiceStore({ getItem: refuse, setItem: refuse }, "color", colorOf);

    store.pick("blue");

    expect(store.choice()).toBe("blue");
  });
});
