// Writes an exported file to the cache and opens the system share sheet. Shared by every export
// on the phone (history, settle-ups); needs a dev client built with expo-file-system and expo-sharing.
import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";

export interface ShareDevice {
  /** Writes base64 bytes to the cache; answers the file URI. */
  writeFile(name: string, base64: string): Promise<string>;
  /** Opens the system share sheet. */
  share(uri: string, mimeType: string): Promise<void>;
}

export const shareDevice: ShareDevice = {
  async writeFile(name, base64) {
    const file = new File(Paths.cache, name);
    await file.write(base64, { encoding: "base64" });
    return file.uri;
  },
  share: (uri, mimeType) => shareAsync(uri, { mimeType }),
};
