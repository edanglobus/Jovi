// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). The look this browser
// keeps: a plain word in localStorage under `jovi.look`, no secret and nothing personal.
import { afterEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/auth.fake";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { createBackgroundStore, createLookStore } from "./look-store";

const KEY = "jovi.look";
type Kept = Pick<Storage, "getItem" | "setItem">;

const refuse = () => {
  throw new DOMException("No storage here", "SecurityError");
};

/** The app opens in a browser that keeps `storage`, on a computer set to light or dark. */
function open({ storage = memoryStorage(), isDark = false }: { storage?: Kept; isDark?: boolean }) {
  const computer = stubWindowWidth(1440, isDark);
  const store = createLookStore({
    storage,
    darkQuery: matchMedia("(prefers-color-scheme: dark)"),
  });
  return { computer, store, now: () => [store.choice(), store.look()] };
}

function keeping(word: string) {
  const storage = memoryStorage();
  storage.setItem(KEY, word);
  return storage;
}

afterEach(() => vi.unstubAllGlobals());

describe("the look store (B672)", () => {
  it("Given nothing was chosen, when the app opens, then it is Light, also on a computer set to dark", () => {
    const looks = [false, true].map((isDark) => open({ isDark }).now());

    expect(looks).toEqual([
      ["light", "light"],
      ["light", "light"],
    ]);
  });

  it("Given Dark is picked, then it is dark at once, those who listen hear it, and the word is saved", () => {
    const storage = memoryStorage();
    const { store, now } = open({ storage });
    const heard = vi.fn();
    store.subscribe(heard);

    store.pick("dark");

    expect(now()).toEqual(["dark", "dark"]);
    expect(heard).toHaveBeenCalled();
    expect(storage.getItem(KEY)).toBe("dark");
  });

  it("Given Dark was chosen, when the page opens again, then it is dark", () => {
    const storage = memoryStorage();
    open({ storage }).store.pick("dark");

    const again = open({ storage }).now();

    expect(again).toEqual(["dark", "dark"]);
  });

  it("Given Same as computer, when the computer turns dark or light, then the look follows without a reload", () => {
    const { computer, store } = open({});
    store.pick("device");
    const heard: string[] = [];
    store.subscribe(() => heard.push(store.look()));

    computer.turnDark(true);
    computer.turnDark(false);

    expect(heard).toEqual(["dark", "light"]);
    expect(store.choice()).toBe("device");
  });

  it.each(["light", "dark"] as const)(
    "Given %s was chosen, when the computer turns dark or light, then the look stays",
    (choice) => {
      const { computer, store } = open({ storage: keeping(choice) });
      store.subscribe(() => undefined);

      computer.turnDark(true);
      const onDark = store.look();
      computer.turnDark(false);

      expect([onDark, store.look()]).toEqual([choice, choice]);
    },
  );

  it("Given a saved value this version does not know, when the app opens, then it is Light and nothing breaks", () => {
    const { store, now } = open({ storage: keeping("midnight"), isDark: true });

    const opened = now();
    store.pick("dark");

    expect(opened).toEqual(["light", "light"]);
    expect(now()).toEqual(["dark", "dark"]);
  });

  it("Given the browser refuses to save, when Dark is picked, then it works until the page closes", () => {
    const storage: Kept = { getItem: () => null, setItem: refuse };
    const { store, now } = open({ storage });

    store.pick("dark");
    const picked = now();
    const again = open({ storage }).now();

    expect(picked).toEqual(["dark", "dark"]);
    expect(again).toEqual(["light", "light"]);
  });

  it("Given the browser refuses to read too, when the app opens, then it is Light, and Dark still works", () => {
    const { store, now } = open({ storage: { getItem: refuse, setItem: refuse } });

    const opened = now();
    store.pick("dark");

    expect(opened).toEqual(["light", "light"]);
    expect(now()).toEqual(["dark", "dark"]);
  });

  it("Given a part that no longer listens, when the look changes, then it is not told", () => {
    const { store } = open({});
    const heard = vi.fn();
    const stop = store.subscribe(heard);

    stop();
    store.pick("dark");

    expect(heard).not.toHaveBeenCalled();
  });
});

describe("the background store (B673)", () => {
  const BACKGROUND_KEY = "jovi.background";

  it("Given nothing was chosen, then it is Clean; given Sand is picked, then it is on at once, heard and saved apart from the look", () => {
    const storage = keeping("dark");
    const store = createBackgroundStore({ storage });
    const opened = store.choice();
    const heard = vi.fn();
    store.subscribe(heard);

    store.pick("sand");
    const again = createBackgroundStore({ storage }).choice();

    expect([opened, store.choice(), again]).toEqual(["clean", "sand", "sand"]);
    expect(heard).toHaveBeenCalledTimes(1);
    expect([storage.getItem(KEY), storage.getItem(BACKGROUND_KEY)]).toEqual(["dark", "sand"]);
  });

  it("Given a saved value this version does not know, when the app opens, then it is Clean and nothing breaks", () => {
    const storage = memoryStorage();
    storage.setItem(BACKGROUND_KEY, "beach");

    const store = createBackgroundStore({ storage });

    expect(store.choice()).toBe("clean");
  });

  it("Given the browser refuses to read and to save, when Sky is picked, then it works until the page closes", () => {
    const storage: Kept = { getItem: refuse, setItem: refuse };
    const store = createBackgroundStore({ storage });
    const opened = store.choice();

    store.pick("sky");

    expect([opened, store.choice()]).toEqual(["clean", "sky"]);
    expect(createBackgroundStore({ storage }).choice()).toBe("clean");
  });
});
