// Writes an exported file to the cache and opens the system share sheet. Shared by every export
// on the phone (history, settle-ups); needs a dev client built with expo-file-system and expo-sharing.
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

export const shareDevice: ShareDevice = {
  async writeFile(name, base64) {
    const file = new File(Paths.cache, name);
    await file.write(base64, { encoding: "base64" });
    return file.uri;
  },
  async downloadFile(url, name) {
    const file = new File(Paths.cache, name);
    // A file left by an earlier open of the same export is replaced.
    if (file.exists) file.delete();
    const saved = await File.downloadFileAsync(url, file);
    return saved.uri;
  },
  share: (uri, mimeType) => shareAsync(uri, { mimeType }),
};

/** One person's own folder in the cache. An id that names no folder would be everyone's. */
function personFolder(userId: string): Directory {
  const part = userId.replace(/[^A-Za-z0-9-]/g, "");
  if (part === "") throw new Error("No folder for this person");
  return new Directory(Paths.cache, "my-data", part);
}

/** "Download my data" (B324): kept apart per person, so the wipe of a deleted account finds it. */
export const personFiles = {
  /** Answers the file URI. */
  async write(userId: string, name: string, base64: string): Promise<string> {
    const folder = personFolder(userId);
    folder.create({ intermediates: true, idempotent: true });
    const file = new File(folder, name);
    await file.write(base64, { encoding: "base64" });
    return file.uri;
  },
  async remove(userId: string): Promise<void> {
    const folder = personFolder(userId);
    if (folder.exists) folder.delete();
  },
};
