// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324): the wipe removes the
// person's whole kept photo folder. The adapter loads its native modules with `require`, so the
// test hands it a map of files there. And agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578):
// the names the tidy starts from.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expoPhotoDevice, removeKeptFolder } from "./expo-photo-device";

vi.mock("expo", () => ({ requireOptionalNativeModule: () => ({}) }));

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const ofDani = (name: string) => `file:///document/photos/${DANI}/${name}.jpg`;
const ofMike = `file:///document/photos/${MIKE}/photo-3.jpg`;

// Vitest gives each module a real `require`, which a stubbed global does not reach.
interface NodeModule {
  _load(name: string, ...rest: unknown[]): unknown;
}
const nodeModule = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:module") as NodeModule;

let files: Set<string>;

type Part = string | { uri: string };
class Directory {
  uri: string;
  constructor(...parts: Part[]) {
    this.uri = parts
      .map((part) => (typeof part === "string" ? part : part.uri).replace(/\/+$/, ""))
      .join("/");
  }
  get exists() {
    return [...files].some((uri) => uri.startsWith(`${this.uri}/`));
  }
  // As iOS may answer: the same folder under its other path.
  list() {
    if (!this.exists) throw new Error("no such directory");
    return [...files]
      .filter((uri) => uri.startsWith(`${this.uri}/`))
      .map((uri) => ({
        uri: uri.replace("file:///", "file:///private/"),
        name: uri.slice(this.uri.length + 1),
      }));
  }
  delete() {
    if (!this.exists) throw new Error("no such directory");
    for (const uri of [...files]) if (uri.startsWith(`${this.uri}/`)) files.delete(uri);
  }
}

const nativeModules: Record<string, unknown> = {
  "expo-file-system": { Directory, Paths: { document: { uri: "file:///document" } } },
  "expo-image-manipulator": {},
  "expo-crypto": {},
  "expo/fetch": {},
};

beforeEach(() => {
  files = new Set([ofDani("photo-1"), ofDani("photo-2"), ofMike]);
  const load = nodeModule._load;
  vi.spyOn(nodeModule, "_load").mockImplementation(
    (name, ...rest) => nativeModules[name] ?? load.call(nodeModule, name, ...rest),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Kept photos and the wipe (B324)", () => {
  it("Given the delete answers 200, then kept photos of this person are gone, also one no list names, and another person's stay", async () => {
    await removeKeptFolder(DANI);

    expect([...files]).toEqual([ofMike]);
  });

  it("Given a person with no kept photo, when the wipe runs twice, then it works", async () => {
    await removeKeptFolder(DANI);

    await expect(removeKeptFolder(DANI)).resolves.toBeUndefined();
    expect([...files]).toEqual([ofMike]);
  });

  it.each(["", "..", "/"])(
    'Given an id that names no folder ("%s"), when the wipe runs, then no one\'s photo is removed',
    async (id) => {
      await removeKeptFolder(id).catch(() => undefined);

      expect(files.size).toBe(3);
    },
  );
});

describe("The names of the kept photos (B578)", () => {
  it("Given kept photos of two people, when the phone lists them, then only this person's names come, and no other file", async () => {
    files.add(`file:///document/photos/${DANI}/.DS_Store`);

    expect(await expoPhotoDevice(DANI)?.keptNames()).toEqual(["photo-1.jpg", "photo-2.jpg"]);
  });

  it("Given a person who never kept a photo, when the phone lists them, then there are none", async () => {
    files = new Set([ofMike]);

    expect(await expoPhotoDevice(DANI)?.keptNames()).toEqual([]);
  });
});
