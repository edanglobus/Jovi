// An .xlsx is a zip. We unpack only the parts we read, by the zip's own list, with a hard stop: a small
// file can unpack to gigabytes. Nothing else ever opens a stranger's zip.
import { inflateRawSync } from "node:zlib";
import { Refused } from "./refused";

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const MAX_ENTRIES = 2_000;

interface Entry {
  name: string;
  packed: Buffer;
  method: number;
  next: number;
}

/** Where the list of files starts and how many it has. Null: no list, so no zip. */
function listOf(zip: Buffer): { at: number; entries: number } | null {
  let end = zip.length - 22;
  const stop = Math.max(0, end - 65_535);
  while (end >= stop && zip.readUInt32LE(end) !== END) end--;
  if (end < stop) return null;
  return { at: zip.readUInt32LE(end + 16), entries: zip.readUInt16LE(end + 10) };
}

function entryAt(zip: Buffer, at: number): Entry | null {
  if (zip.readUInt32LE(at) !== ENTRY) return null;
  const size = zip.readUInt32LE(at + 20);
  const nameLength = zip.readUInt16LE(at + 28);
  const local = zip.readUInt32LE(at + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const packed = zip.subarray(start, start + size);
  if (packed.length !== size) return null;
  return {
    name: zip.toString("utf8", at + 46, at + 46 + nameLength),
    packed,
    method: zip.readUInt16LE(at + 10),
    next: at + 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32),
  };
}

export interface Zip {
  has(name: string): boolean;
  /** The bytes of one part; undefined when it isn't there. Throws `Refused` past the limit of the whole file. */
  part(name: string): Buffer | undefined;
}

/** Null: not a zip we can read. */
export function openZip(bytes: Uint8Array, maxBytes: number): Zip | null {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = new Map<string, Entry>();
  try {
    const list = listOf(zip);
    if (!list) return null;
    if (list.entries > MAX_ENTRIES) throw new Refused("too_big");
    let { at } = list;
    for (let n = 0; n < list.entries; n++) {
      const entry = entryAt(zip, at);
      if (!entry) return null;
      entries.set(entry.name, entry);
      at = entry.next;
    }
  } catch (error) {
    if (error instanceof Refused) throw error;
    return null;
  }
  let left = maxBytes;
  const unpack = ({ method, packed }: Entry) => {
    if (method !== 8 || packed.length === 0) return packed;
    try {
      return inflateRawSync(packed, { maxOutputLength: Math.max(left, 1) });
    } catch (error) {
      if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE")
        throw new Refused("too_big");
      throw error;
    }
  };
  return {
    has: (name) => entries.has(name),
    part(name) {
      const entry = entries.get(name);
      if (!entry) return undefined;
      const bytesOfIt = unpack(entry);
      left -= bytesOfIt.length;
      if (left < 0) throw new Refused("too_big");
      return bytesOfIt;
    },
  };
}
