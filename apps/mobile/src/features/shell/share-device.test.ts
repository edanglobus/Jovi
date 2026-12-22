// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324): "Download my data" is
// written to the person's own folder in the cache, so a wipe can remove it. expo-file-system is a
// map of files here; no native code.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { personFiles } from "./share-device";

const disk = vi.hoisted(() => ({ files: new Map<string, string>() }));
vi.mock("expo-sharing", () => ({ shareAsync: async () => undefined }));
vi.mock("expo-file-system", () => {
  type Part = string | { uri: string };
  const join = (parts: Part[]) =>
    parts
      .map((part) => (typeof part === "string" ? part : part.uri))
      .map((part) => part.replace(/\/+$/, ""))
      .join("/");
  class Directory {
    uri: string;
    constructor(...parts: Part[]) {
      this.uri = join(parts);
    }
    get exists() {
      return [...disk.files.keys()].some((uri) => uri.startsWith(`${this.uri}/`));
    }
    create() {
      // Folders are only the start of a file's uri here.
    }
    delete() {
      if (!this.exists) throw new Error("no such directory");
      for (const uri of [...disk.files.keys()]) {
        if (uri.startsWith(`${this.uri}/`)) disk.files.delete(uri);
      }
    }
  }
  class File {
    uri: string;
    constructor(...parts: Part[]) {
      this.uri = join(parts);
    }
    get exists() {
      return disk.files.has(this.uri);
    }
    write(content: string) {
      disk.files.set(this.uri, content);
    }
    delete() {
      if (!disk.files.delete(this.uri)) throw new Error("no such file");
    }
  }
  return { Directory, File, Paths: { cache: { uri: "file:///cache" } } };
});

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const OTHER_EXPORT = "file:///cache/history-2026-11.xlsx";

beforeEach(() => {
  disk.files.clear();
  disk.files.set(OTHER_EXPORT, "other");
});

describe("Download my data on the phone (B324)", () => {
  it("Given the export file was shared, when the wipe runs, then it is gone from the app's cache, and another person's file stays", async () => {
    const ofDani = await personFiles.write(DANI, "jovi-jobs.xlsx", "UEsDBA==");
    const ofMike = await personFiles.write(MIKE, "jovi-jobs.xlsx", "UEsDBA==");
    const written = [...disk.files.keys()];

    await personFiles.remove(DANI);

    expect(written).toEqual([OTHER_EXPORT, ofDani, ofMike]);
    expect(ofDani).toMatch(/^file:\/\/\/cache\/.+\/jovi-jobs\.xlsx$/);
    expect([...disk.files.keys()]).toEqual([OTHER_EXPORT, ofMike]);
  });

  it("Given no export was made, when the wipe runs, then it works and removes nothing", async () => {
    await personFiles.write(MIKE, "jovi-jobs.xlsx", "UEsDBA==");

    await personFiles.remove(DANI);

    expect(disk.files.size).toBe(2);
  });

  it.each(["", "..", "/", "../.."])(
    'Given an id that names no folder ("%s"), when the wipe runs, then no one\'s file is removed',
    async (id) => {
      await personFiles.write(MIKE, "jovi-jobs.xlsx", "UEsDBA==");

      await personFiles.remove(id).catch(() => undefined);

      expect(disk.files.size).toBe(2);
    },
  );
});
