// The phone parts a photo needs (B171), behind a port so tests pass a fake: the shrinker, files,
// the hash and the PUT to Storage. The expo adapter is in expo-photo-device.ts.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import type { PhotoSize } from "./photo-size";

/**
 * What Storage answered a PUT (`putAnswerFor`): `already_there` is its 409, also as a 400
 * Duplicate (an earlier PUT landed), `unreachable` a network error, a 5xx, or any other 400 or
 * 403 (the signed link ran out; try again later with a fresh one), `refused` any other 4xx.
 */
export type PutAnswer =
  | { kind: "ok" | "already_there" | "unreachable" }
  | { kind: "refused"; status: number };

export interface PhotoDevice {
  /** Draws the photo upright at `size` and saves it as JPEG in the cache folder. */
  shrink(uri: string, size: PhotoSize, quality: number): Promise<{ uri: string } & PhotoSize>;
  readBytes(uri: string): Promise<Uint8Array>;
  /** Writes into the signed-in person's photo folder (kept until sent); answers its uri. */
  writeKept(name: string, bytes: Uint8Array): Promise<string>;
  /** Deletes a kept photo or the exact file `shrink` returned; any other uri is left alone. */
  remove(uri: string): Promise<void>;
  /**
   * The uri of a kept photo by its saved name, in the person's folder as it is now (it can move on
   * an app update). Null for a name that is not a kept photo: nothing else is sent or deleted.
   */
  keptUri(name: string): string | null;
  /** The names of all kept photos in the person's folder now. */
  keptNames(): Promise<string[]>;
  exists(uri: string): Promise<boolean>;
  /** Hex SHA-256 of the bytes. */
  sha256(bytes: Uint8Array): Promise<string>;
  /** PUTs the file's raw bytes to a signed link. */
  put(url: string, uri: string, mimeType: string): Promise<PutAnswer>;
}
