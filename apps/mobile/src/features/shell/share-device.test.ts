// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324): "Download my data" is
// written to the person's own folder in the cache, so a wipe can remove it. expo-file-system is a
// map of files here; no native code.
import { type AuthSession, createSessionStore, unconfiguredAuthClient } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createExportFiles, personFiles, SHARED_FILE_KEEP_MS } from "./share-device";

const disk = vi.hoisted(() => ({
  files: new Map<string, string>(),
  folders: new Set<string>(),
  /** A folder or file with one of these in it can't be removed. */
  locked: new Set<string>(),
  /** A write or download waits for this once part of the file is there, then may fail. */
  finish: async (): Promise<void> => undefined,
}));
const sheet = vi.hoisted(() => ({ open: async (_uri: string): Promise<void> => undefined }));
vi.mock("expo-sharing", () => ({ shareAsync: (uri: string) => sheet.open(uri) }));
vi.mock("expo-file-system", () => {
  type Part = string | { uri: string };
  const join = (parts: Part[]) =>
    parts
      .map((part) => (typeof part === "string" ? part : part.uri))
      .map((part) => part.replace(/\/+$/, ""))
      .join("/");
  const refuseLocked = (uri: string) => {
    if (![...disk.locked].some((one) => one === uri || one.startsWith(`${uri}/`))) return;
    // As the phone does: the message names the file.
    throw Object.assign(new Error(`can't remove ${[...disk.locked]}`), { name: "DiskError" });
  };
  class Entry {
    uri: string;
    constructor(...parts: Part[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf("/") + 1);
    }
    get parentDirectory() {
      return new Directory(this.uri.slice(0, this.uri.lastIndexOf("/")));
    }
  }
  class Directory extends Entry {
    get exists(): boolean {
      const isIn = (uri: string) => uri.startsWith(`${this.uri}/`);
      return disk.folders.has(this.uri) || [...disk.files.keys(), ...disk.folders].some(isIn);
    }
    create() {
      disk.folders.add(this.uri);
    }
    list() {
      if (!this.exists) throw new Error("no such directory");
      const start = `${this.uri}/`;
      const names = [...disk.files.keys(), ...disk.folders]
        .filter((uri) => uri.startsWith(start))
        .map((uri) => uri.slice(start.length).split("/")[0] ?? "");
      return [...new Set(names)].map((name) =>
        disk.files.has(start + name) ? new File(this, name) : new Directory(this, name),
      );
    }
    delete() {
      if (!this.exists) throw new Error("no such directory");
      refuseLocked(this.uri);
      for (const uri of [...disk.files.keys()]) {
        if (uri.startsWith(`${this.uri}/`)) disk.files.delete(uri);
      }
      for (const uri of [...disk.folders]) {
        if (uri === this.uri || uri.startsWith(`${this.uri}/`)) disk.folders.delete(uri);
      }
    }
  }
  class File extends Entry {
    static async downloadFileAsync(url: string, to: File) {
      await to.write(url);
      return to;
    }
    get exists() {
      return disk.files.has(this.uri);
    }
    get extension() {
      return /\.[^.]+$/.exec(this.name)?.[0] ?? "";
    }
    async write(content: string) {
      if (!this.parentDirectory.exists) throw new Error("no such directory");
      disk.files.set(this.uri, "part of it");
      await disk.finish();
      disk.files.set(this.uri, content);
    }
    delete() {
      refuseLocked(this.uri);
      if (!disk.files.delete(this.uri)) throw new Error("no such file");
    }
  }
  return { Directory, File, Paths: { cache: new Directory("file:///cache") } };
});

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const OTHER_EXPORT = "file:///cache/history-2026-11.xlsx";

beforeEach(() => {
  disk.files.clear();
  disk.folders.clear();
  disk.locked.clear();
  disk.finish = async () => undefined;
  sheet.open = async () => undefined;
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

// Spec: agent-os/specs/2026-12-23-0941-clear-exports-and-draft (B489). Assumed:
// `createExportFiles(session)` is made at module load, which is the app start: it removes what was
// left behind and follows the session. Its `shareDeviceNow()` gives a ShareDevice bound to the
// person signed in now.
const FIVE_MINUTES = 5 * 60 * 1000;
const EXPORTS = "file:///cache/exports";
const PHOTO = "file:///cache/photo.jpg";
const NAME = "Jovi November.xlsx";
const LINK = "https://storage.example/exports/abc.xlsx?token=secret";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** An app start on this phone: the exports first, then the saved session is read. */
async function startApp(userId: string | null) {
  const sessionOf = (id: string, token = `token-${id}`): AuthSession => ({
    userId: id,
    accessToken: token,
  });
  let saved = userId ? sessionOf(userId) : null;
  let changed: (session: AuthSession | null) => void = () => undefined;
  const session = createSessionStore({
    ...unconfiguredAuthClient,
    getSession: async () => saved,
    onSessionChange: (listener) => {
      changed = listener;
      return () => undefined;
    },
  });
  const files = createExportFiles(session);
  await session.start();
  return {
    session,
    deviceNow: files.shareDeviceNow,
    signIn(id: string, token?: string) {
      saved = sessionOf(id, token);
      changed(saved);
    },
  };
}

/** Something that ends only when the test says so. */
function held() {
  let end: () => void = () => undefined;
  const ended = new Promise<void>((resolve) => {
    end = resolve;
  });
  return { ended, end: () => end() };
}

const exportsOnDisk = () => [...disk.files.keys()].filter((uri) => uri !== PHOTO);

const ways = [
  ["write", "writeFile", "UEsDBA=="],
  ["download", "downloadFile", LINK],
] as const;
type Device = ReturnType<Awaited<ReturnType<typeof startApp>>["deviceNow"]>;
const make = (device: Device, way: "writeFile" | "downloadFile", from: string) =>
  way === "writeFile" ? device.writeFile(NAME, from) : device.downloadFile(from, NAME);

describe("Exported files leave the phone (B489)", () => {
  const warn = vi.spyOn(console, "warn");

  beforeEach(() => {
    vi.useFakeTimers();
    warn.mockReset();
    disk.files.clear();
    disk.files.set(PHOTO, "photo");
  });
  afterEach(() => {
    expect(disk.files.has(PHOTO)).toBe(true);
    vi.useRealTimers();
  });

  describe("after sharing", () => {
    it("Given an export was shared, when 5 minutes passed since the sheet closed, then its file is gone from the cache, and not before", async () => {
      const device = (await startApp(DANI)).deviceNow();
      const uri = await device.writeFile(NAME, "UEsDBA==");
      await device.share(uri, XLSX);

      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 1);
      const justBefore = exportsOnDisk();
      await vi.advanceTimersByTimeAsync(1);

      expect(justBefore).toEqual([uri]);
      expect(exportsOnDisk()).toEqual([]);
      expect(SHARED_FILE_KEEP_MS).toBe(FIVE_MINUTES);
    });

    it("Given the share sheet is still open, when more than 5 minutes pass, then the file stays", async () => {
      const device = (await startApp(DANI)).deviceNow();
      const uri = await device.writeFile(NAME, "UEsDBA==");
      sheet.open = () => held().ended;
      void device.share(uri, XLSX);

      await vi.advanceTimersByTimeAsync(FIVE_MINUTES * 3);

      expect(exportsOnDisk()).toEqual([uri]);
    });

    it("Given a sheet is open, when the same export is made again, then both files exist, and removing one leaves the other", async () => {
      const app = await startApp(DANI);
      const first = await app.deviceNow().writeFile(NAME, "first");
      sheet.open = () => held().ended;
      void app.deviceNow().share(first, XLSX);

      const second = await app.deviceNow().writeFile(NAME, "second");
      const both = exportsOnDisk();
      sheet.open = async () => undefined;
      await app.deviceNow().share(second, XLSX);
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES);

      expect(both).toEqual([first, second]);
      expect(exportsOnDisk()).toEqual([first]);
      expect(disk.files.get(first)).toBe("first");
    });

    it("Given the share fails, when it ends, then the file is removed at once and the screen still gets the error", async () => {
      const device = (await startApp(DANI)).deviceNow();
      const uri = await device.writeFile(NAME, "UEsDBA==");
      const noSheet = new Error("no app takes this file");
      sheet.open = async () => {
        throw noSheet;
      };

      await expect(device.share(uri, XLSX)).rejects.toBe(noSheet);

      expect(exportsOnDisk()).toEqual([]);
    });

    it.each(ways)(
      "Given a %s fails, when it ends, then no part of the file stays and the screen still gets the error",
      async (_words, way, from) => {
        const device = (await startApp(DANI)).deviceNow();
        const full = new Error("disk full");
        disk.finish = async () => {
          throw full;
        };

        await expect(make(device, way, from)).rejects.toBe(full);

        expect(exportsOnDisk()).toEqual([]);
      },
    );

    it.each(ways)(
      "Given a place that exports with a %s, when it shares, then its file is in the exports folder of the person signed in",
      async (_words, way, from) => {
        const device = (await startApp(DANI)).deviceNow();
        const shared: string[] = [];
        sheet.open = async (uri) => {
          shared.push(uri);
        };

        await device.share(await make(device, way, from), XLSX);

        expect(shared).toEqual(exportsOnDisk());
        const [folder, person, one, name, ...rest] = (shared[0] ?? "")
          .replace("file:///cache/", "")
          .split("/");
        expect([folder, person, name, rest]).toEqual(["exports", DANI, NAME, []]);
        expect(one).toBeTruthy();
      },
    );
  });

  describe("file name", () => {
    // A tech's name is part of a file name, and a person types that.
    it.each([
      ["Jovi A/B Keys.xlsx", "Jovi A-B Keys.xlsx"],
      ["Jovi A\\B Keys.xlsx", "Jovi A-B Keys.xlsx"],
      ["../../../photo.jpg", "..-..-..-photo.jpg"],
      ["..", "export"],
      [".", "export"],
      ["", "export"],
    ])(
      'Given a file name that could point to another folder ("%s"), when it is written or downloaded, then the file stays in its own folder with a safe name',
      async (name, safe) => {
        const device = (await startApp(DANI)).deviceNow();

        const uris = [
          await device.writeFile(name, "UEsDBA=="),
          await device.downloadFile(LINK, name),
        ];

        expect(exportsOnDisk()).toEqual(uris);
        for (const uri of uris) {
          const [person, one, file, ...rest] = uri.replace(`${EXPORTS}/`, "").split("/");
          expect([person, file, rest]).toEqual([DANI, safe, []]);
          expect(one).toBeTruthy();
        }
      },
    );
  });

  describe("left behind", () => {
    it.each([
      ["Dani", DANI],
      ["Mike", MIKE],
      ["nobody", null],
    ])(
      "Given files left by a crash or by a sheet that never closed, when the app starts, then all are gone, whoever is signed in (%s)",
      async (_who, userId) => {
        disk.files.set(`${EXPORTS}/${DANI}/1/${NAME}`, "crash");
        disk.files.set(`${EXPORTS}/${MIKE}/1/${NAME}`, "sheet never closed");

        await startApp(userId);

        expect(exportsOnDisk()).toEqual([]);
      },
    );

    it("Given `.xlsx` files in the cache root and a `my-data` folder from an older build, when the app starts, then they are gone and every other file in the cache stays", async () => {
      const others = ["file:///cache/notes.txt", "file:///cache/picker/price-list.xlsx"];
      for (const uri of others) disk.files.set(uri, "not ours");
      disk.files.set(OTHER_EXPORT, "older build");
      disk.files.set(`file:///cache/my-data/${DANI}/jovi-jobs.xlsx`, "older build");

      await startApp(null);

      expect(exportsOnDisk()).toEqual(others);
    });

    it("Given nothing was exported, when the app starts or the person leaves, then nothing fails", async () => {
      const app = await startApp(DANI);

      await app.session.signOut();

      expect(app.session.state().status).toBe("signed_out");
      expect(warn).not.toHaveBeenCalled();
    });

    it("Given a file can't be removed, when the person signs out, then the sign out still ends, only the error's name is logged, and the next app start removes the file", async () => {
      const app = await startApp(DANI);
      const uri = await app.deviceNow().writeFile(NAME, "UEsDBA==");
      disk.locked.add(uri);

      await app.session.signOut();
      const afterSignOut = exportsOnDisk();
      const logged = JSON.stringify(
        warn.mock.calls.flat().map((part) => (part instanceof Error ? part.message : part)),
      );
      disk.locked.clear();
      await startApp(null);

      expect(app.session.state().status).toBe("signed_out");
      expect(afterSignOut).toEqual([uri]);
      expect(logged).toContain("DiskError");
      for (const secret of [NAME, DANI, "file://"]) expect(logged).not.toContain(secret);
      expect(exportsOnDisk()).toEqual([]);
    });
  });

  describe("when the person leaves", () => {
    type App = Awaited<ReturnType<typeof startApp>>;
    it.each<[string, (app: App) => unknown]>([
      ["Dani signs out", (app) => app.session.signOut()],
      ["her session ends by a 401", (app) => app.session.signOutIfToken(`token-${DANI}`)],
      ["Mike signs in", (app) => app.signIn(MIKE)],
    ])(
      "Given shared files and a sheet still open, when %s, then all her files are gone at once",
      async (_how, leave) => {
        const app = await startApp(DANI);
        const device = app.deviceNow();
        await device.share(await device.writeFile(NAME, "shared"), XLSX);
        const open = await device.writeFile(NAME, "sheet open");
        sheet.open = () => held().ended;
        void device.share(open, XLSX);
        const before = exportsOnDisk().length;

        await leave(app);

        expect(before).toBe(2);
        expect(exportsOnDisk()).toEqual([]);
      },
    );

    it("Given a refreshed session of the same person, when it arrives, then no file is removed", async () => {
      const app = await startApp(DANI);
      const device = app.deviceNow();
      const uri = await device.writeFile(NAME, "UEsDBA==");

      app.signIn(DANI, "refreshed-token");
      await device.share(uri, XLSX);

      expect(exportsOnDisk()).toEqual([uri]);
    });

    it.each(ways)(
      "Given Dani pressed Export, when she leaves and Mike signs in before the answer lands, then no file is written and no share sheet opens (%s)",
      async (_words, way, from) => {
        const app = await startApp(DANI);
        const opened = vi.fn(async () => undefined);
        sheet.open = opened;
        const device = app.deviceNow();

        await app.session.signOut();
        app.signIn(MIKE);
        await expect(make(device, way, from)).rejects.toThrow();
        await expect(device.share(`${EXPORTS}/${DANI}/1/${NAME}`, XLSX)).rejects.toThrow();
        // Dani back again is a new log in: the old press is still over.
        app.signIn(DANI);
        await expect(make(device, way, from)).rejects.toThrow();

        expect(exportsOnDisk()).toEqual([]);
        expect(opened).not.toHaveBeenCalled();
      },
    );

    it.each(ways)(
      "Given Dani's file is on its way (%s), when she leaves before it is done, then the file is removed and no share sheet opens",
      async (_words, way, from) => {
        const app = await startApp(DANI);
        const opened = vi.fn(async () => undefined);
        sheet.open = opened;
        const slow = held();
        disk.finish = () => slow.ended;
        const device = app.deviceNow();
        const press = make(device, way, from).then((uri) => device.share(uri, XLSX));
        const failed = expect(press).rejects.toThrow();
        await vi.advanceTimersByTimeAsync(0);
        const onItsWay = exportsOnDisk().length;

        await app.session.signOut();
        slow.end();
        await failed;

        expect(onItsWay).toBe(1);
        expect(exportsOnDisk()).toEqual([]);
        expect(opened).not.toHaveBeenCalled();
      },
    );

    it("Given Dani's account is deleted, when the wipe runs, then all her exports are gone (History, settle-ups, notices, Download my data) and Mike's stay", async () => {
      const device = (await startApp(DANI)).deviceNow();
      const ofMike = `${EXPORTS}/${MIKE}/1/${NAME}`;
      disk.files.set(ofMike, "Mike's");
      await device.writeFile("history.xlsx", "UEsDBA==");
      await device.writeFile("settle-up.xlsx", "UEsDBA==");
      await device.downloadFile(LINK, "notice.xlsx");
      await device.writeFile("jovi-jobs.xlsx", "UEsDBA==");
      const before = exportsOnDisk().length;

      await personFiles.remove(DANI);

      expect(before).toBe(5);
      expect(exportsOnDisk()).toEqual([ofMike]);
    });

    // The token's claims say owner or tech, and the business: the wipe must not look at them.
    it.each(["owner in A", "owner in B", "tech in A", "tech in B"])(
      "Given the %s, when they leave the phone, then the same wipes run with no role and no business id",
      async (who) => {
        const app = await startApp(null);
        app.signIn(DANI, `claims: ${who}`);
        await app.deviceNow().writeFile(NAME, "UEsDBA==");
        const before = exportsOnDisk().length;

        await app.session.signOut();

        expect(before).toBe(1);
        expect(exportsOnDisk()).toEqual([]);
      },
    );
  });
});
