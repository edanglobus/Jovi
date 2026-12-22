// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324): the wipe removes the
// person's whole kept photo folder. The adapter loads its native modules with `require`, so the
// test hands it a map of files there.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { removeKeptFolder } from "./expo-photo-device";

vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));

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
  delete() {
    if (!this.exists) throw new Error("no such directory");
    for (const uri of [...files]) if (uri.startsWith(`${this.uri}/`)) files.delete(uri);
  }
}

beforeEach(() => {
  files = new Set([ofDani("photo-1"), ofDani("photo-2"), ofMike]);
  const load = nodeModule._load;
  vi.spyOn(nodeModule, "_load").mockImplementation((name, ...rest) =>
    name === "expo-file-system"
      ? { Directory, Paths: { document: { uri: "file:///document" } } }
      : load.call(nodeModule, name, ...rest),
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
