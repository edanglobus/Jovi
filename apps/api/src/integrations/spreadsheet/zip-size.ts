// An .xlsx is a zip. A small one can unpack to gigabytes, so it is unpacked here first with a
// hard stop, before ExcelJS puts it all in memory.
import { inflateRawSync } from "node:zlib";

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const MAX_ENTRIES = 2_000;

export type ZipAnswer = "ok" | "too_big" | "broken";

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

/** Bytes it unpacks to. Throws ERR_BUFFER_TOO_LARGE past `most`. */
const unpackedSize = ({ method, packed }: Entry, most: number) =>
  method === 8 && packed.length > 0
    ? inflateRawSync(packed, { maxOutputLength: Math.max(most, 1) }).length
    : packed.length;

/** Checks every file in the zip. `names` collects them, to tell an .xlsx from another zip. */
export function checkZip(bytes: Uint8Array, maxBytes: number, names: Set<string>): ZipAnswer {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const list = listOf(zip);
    if (!list) return "broken";
    if (list.entries > MAX_ENTRIES) return "too_big";
    let { at } = list;
    let left = maxBytes;
    for (let n = 0; n < list.entries; n++) {
      const entry = entryAt(zip, at);
      if (!entry) return "broken";
      names.add(entry.name);
      left -= unpackedSize(entry, left);
      if (left < 0) return "too_big";
      at = entry.next;
    }
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" ? "too_big" : "broken";
  }
}
