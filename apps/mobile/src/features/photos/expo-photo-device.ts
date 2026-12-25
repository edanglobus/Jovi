// The expo adapter of the PhotoDevice port (B171): expo-image-manipulator shrinks, expo-file-system
// keeps the file in the documents folder (the OS may empty the cache while it waits), expo-crypto
// hashes, expo/fetch PUTs the raw bytes. Not unit tested (vitest is pure TS), like phone-location.
// Native modules load lazily: an app built before expo-image-manipulator has none and must not crash.
import { requireOptionalNativeModule } from "expo";
import type * as ExpoFetch from "expo/fetch";
import type * as ExpoCrypto from "expo-crypto";
import type * as ExpoFileSystem from "expo-file-system";
import type * as ExpoImageManipulator from "expo-image-manipulator";
import { isKeptPhotoUri, keptPhotoUri } from "./kept-folder";
import type { PhotoDevice, PutAnswer } from "./photo-device";
import { putAnswerFor } from "./put-answer";
import { createShrunkFiles } from "./shrunk-files";

// secure folder names: letters, digits and "-" only.
const folderPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

function adapter(userId: string): PhotoDevice {
  const { ImageManipulator, SaveFormat } =
    require("expo-image-manipulator") as typeof ExpoImageManipulator;
  const { Directory, File, Paths } = require("expo-file-system") as typeof ExpoFileSystem;
  const Crypto = require("expo-crypto") as typeof ExpoCrypto;
  const { fetch } = require("expo/fetch") as typeof ExpoFetch;
  const folder = () => new Directory(Paths.document, "photos", folderPart(userId));
  const isKept = (uri: string) => isKeptPhotoUri(uri, folder().uri);
  const shrunk = createShrunkFiles();

  return {
    async shrink(uri, size, quality) {
      const image = await ImageManipulator.manipulate(uri).resize(size).renderAsync();
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
      return { uri: shrunk.add(saved.uri), width: saved.width, height: saved.height };
    },
    readBytes: (uri) => new File(uri).bytes(),
    async writeKept(name, bytes) {
      const dir = folder();
      dir.create({ intermediates: true, idempotent: true });
      const file = new File(dir, name);
      file.write(bytes);
      return file.uri;
    },
    async remove(uri) {
      // A kept photo, or the exact file the shrinker returned: never any other file.
      if (!isKept(uri) && !shrunk.take(uri)) return;
      const file = new File(uri);
      if (file.exists) file.delete();
    },
    keptUri: (name) => keptPhotoUri(name, folder().uri),
    async keptNames() {
      const dir = folder();
      // No folder until the first photo is kept.
      const names = dir.exists ? dir.list().map((entry) => entry.name) : [];
      // By name: the phone may list the folder under another path (iOS: /private/var for /var).
      return names.filter((name) => keptPhotoUri(name, dir.uri) !== null);
    },
    exists: async (uri) => new File(uri).exists,
    sha256: async (bytes) =>
      hex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as BufferSource)),
    async put(url, uri, mimeType): Promise<PutAnswer> {
      if (!isKept(uri)) return { kind: "refused", status: 0 };
      try {
        const body = await new File(uri).bytes();
        const answer = await fetch(url, {
          method: "PUT",
          headers: { "Content-Type": mimeType },
          body,
        });
        const said = answer.ok ? "" : await answer.text().catch(() => "");
        return putAnswerFor(answer.status, said);
      } catch {
        return { kind: "unreachable" };
      }
    },
  };
}

/** The phone's PhotoDevice for one person, or null on a build without the shrinker. */
export function expoPhotoDevice(userId: string): PhotoDevice | null {
  if (requireOptionalNativeModule("ExpoImageManipulator") === null) return null;
  return adapter(userId);
}

/** Removes the whole kept folder of one person (B324), also photos no list names any more. */
export async function removeKeptFolder(userId: string): Promise<void> {
  const part = folderPart(userId);
  // Without it the folder would be everyone's.
  if (part === "") throw new Error("No folder for this person");
  const { Directory, Paths } = require("expo-file-system") as typeof ExpoFileSystem;
  const folder = new Directory(Paths.document, "photos", part);
  if (folder.exists) folder.delete();
}
