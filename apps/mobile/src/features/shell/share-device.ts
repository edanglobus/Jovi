// Writes an exported file to the cache and opens the system share sheet. Shared by every export on
// the phone; needs a dev client built with expo-file-system and expo-sharing. The files hold
// customers and money, so each belongs to one person and leaves the phone soon after sharing.
// Spec: agent-os/specs/2026-12-23-0941-clear-exports-and-draft
import { onPersonLeaves, type SessionStore } from "@jovi/shared";
import { Directory, File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";

export interface ShareDevice {
  /** Writes base64 bytes to the cache; answers the file URI. */
  writeFile(name: string, base64: string): Promise<string>;
  /** Downloads a file into the cache under this name; answers the file URI (B302). */
  downloadFile(url: string, name: string): Promise<string>;
  /** Opens the system share sheet. */
  share(uri: string, mimeType: string): Promise<void>;
}

/**
 * A shared file stays this long after the sheet closes: on Android the sheet "closes" when the
 * other app opens, and that app may read the file a little later.
 */
export const SHARED_FILE_KEEP_MS = 5 * 60 * 1000;

const exportsFolder = () => new Directory(Paths.cache, "exports");

/** One person's own folder in the cache. An id that names no folder would be everyone's. */
function personFolder(userId: string): Directory {
  const part = userId.replace(/[^A-Za-z0-9-]/g, "");
  if (part === "") throw new Error("No folder for this person");
  return new Directory(exportsFolder(), part);
}

function removeIfThere(entry: Directory | File): void {
  if (entry.exists) entry.delete();
}

/** For a remove that must not stop a share or a sign out: the next app start tries again. */
function tryRemove(remove: () => void): void {
  try {
    remove();
  } catch (error) {
    // Only the error's name: its message can hold the file's name, and that a tech's.
    console.warn("export file not removed", error instanceof Error ? error.name : "unknown");
  }
}

/** A name holds what a person typed: a slash or only dots would point to another folder. */
function safeName(name: string): string {
  const safe = name.replace(/[/\\]/g, "-");
  return /^\.*$/.test(safe) ? "export" : safe;
}

let filesMade = 0;

/** Fills a new file in a folder of its own, so it never replaces one a sheet still shares. */
async function makeFile(
  userId: string,
  name: string,
  fill: (file: File) => Promise<unknown>,
): Promise<string> {
  filesMade += 1;
  const folder = new Directory(personFolder(userId), `${Date.now()}-${filesMade}`);
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, safeName(name));
  try {
    await fill(file);
  } catch (error) {
    tryRemove(() => removeIfThere(file));
    throw error;
  }
  return file.uri;
}

/** One person's exports, kept apart so the wipe of a deleted account finds them (B324). */
export const personFiles = {
  /** Answers the file URI. */
  write: (userId: string, name: string, base64: string): Promise<string> =>
    makeFile(userId, name, async (file) => file.write(base64, { encoding: "base64" })),
  /** Throws when it fails, so the wipe stays owed. */
  async remove(userId: string): Promise<void> {
    removeIfThere(personFolder(userId));
  },
};

/** What a crash, a sheet that never closed or an older build left in the cache. */
function removeLeftBehind(): void {
  tryRemove(() => removeIfThere(exportsFolder()));
  // Older builds: "Download my data" had its own folder, the other exports were in the cache root.
  tryRemove(() => removeIfThere(new Directory(Paths.cache, "my-data")));
  tryRemove(() => {
    for (const entry of new Directory(Paths.cache).list()) {
      if (entry instanceof File && entry.extension === ".xlsx") tryRemove(() => entry.delete());
    }
  });
}

/** Make it once, at module load: nothing is exported yet, so all it finds was left behind. */
export function createExportFiles(session: Pick<SessionStore, "state" | "subscribe">) {
  removeLeftBehind();
  /** A new one each time a person leaves, so the same person back again is a new log in. */
  let stay = {};
  onPersonLeaves(session, () => {
    stay = {};
    tryRemove(() => removeIfThere(exportsFolder()));
  });

  return {
    /** For the person signed in now. Ask at the press: once they left, it writes and shares nothing. */
    shareDeviceNow(): ShareDevice {
      const state = session.state();
      const userId = state.status === "signed_in" ? state.session.userId : null;
      const stayAtPress = stay;
      const personHere = (): string => {
        if (userId === null || stay !== stayAtPress) throw new Error("The person left");
        return userId;
      };
      /** A file that was on its way when the person left goes as soon as it is done. */
      const ifStillHere = (uri: string): string => {
        try {
          personHere();
        } catch (error) {
          tryRemove(() => removeIfThere(new File(uri)));
          throw error;
        }
        return uri;
      };
      return {
        async writeFile(name, base64) {
          return ifStillHere(await personFiles.write(personHere(), name, base64));
        },
        async downloadFile(url, name) {
          const download = (file: File) => File.downloadFileAsync(url, file);
          return ifStillHere(await makeFile(personHere(), name, download));
        },
        async share(uri, mimeType) {
          personHere();
          const remove = () => tryRemove(() => removeIfThere(new File(uri)));
          try {
            await shareAsync(uri, { mimeType });
          } catch (error) {
            remove();
            throw error;
          }
          setTimeout(remove, SHARED_FILE_KEEP_MS);
        },
      };
    },
  };
}
