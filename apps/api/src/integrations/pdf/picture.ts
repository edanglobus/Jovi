// Checks an uploaded picture before pdfkit gets it (B454): pdfkit unpacks a PNG with no limit, so a
// small file could fill the memory. Reads only the headers first; a PNG is then unpacked once with a
// hard cap. Refuses the few kinds pdfkit 0.21 draws wrong.
import { promisify } from "node:util";
import { inflate } from "node:zlib";

const MAX_PIXELS = 4_000_000;
/** About 16 MB: 2000 x 2000 with transparency at 8 bits, and a filter byte per row. */
const MAX_UNPACKED = 16_002_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const unpack = promisify(inflate);

const isFairSize = (width: number, height: number) =>
  width > 0 && height > 0 && width * height <= MAX_PIXELS;

/** PNG color type: its samples per pixel and the bit depths it may have. */
const PNG_COLORS: Record<number, { samples: number; depths: number[] }> = {
  0: { samples: 1, depths: [1, 2, 4, 8, 16] },
  2: { samples: 3, depths: [8, 16] },
  3: { samples: 1, depths: [1, 2, 4, 8] },
  4: { samples: 2, depths: [8, 16] },
  6: { samples: 4, depths: [8, 16] },
};
const PALETTE = 3;

/** The passes of an interlaced PNG: first column and row, then the steps. */
const PASSES = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
] as const;

/** The parts of a PNG up to its end, or null when one does not fit in the file. */
function pngParts(file: Buffer) {
  const parts: { type: string; data: Buffer }[] = [];
  let at = PNG_SIGNATURE.length;
  while (at + 12 <= file.length) {
    const end = at + 8 + file.readUInt32BE(at);
    if (end + 4 > file.length) return null;
    const type = file.toString("latin1", at + 4, at + 8);
    if (type === "IEND") return parts;
    parts.push({ type, data: file.subarray(at + 8, end) });
    at = end + 4;
  }
  return null;
}

/** What the size header says, or null when it is no size we draw. */
function pngHeader(data: Buffer) {
  if (data.length !== 13) return null;
  const [width, height] = [data.readUInt32BE(0), data.readUInt32BE(4)];
  const [depth = 0, color = -1, packing, filter, interlace] = data.subarray(8);
  const kind = PNG_COLORS[color];
  if (!isFairSize(width, height) || !kind?.depths.includes(depth)) return null;
  if (packing !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) return null;
  const bits = depth * kind.samples;
  /** Each row has a filter byte in front. */
  const rows = (w: number, h: number) => (w > 0 && h > 0 ? (Math.ceil((w * bits) / 8) + 1) * h : 0);
  const unpacked = interlace
    ? PASSES.reduce(
        (sum, [x, y, dx, dy]) =>
          sum + rows(Math.ceil((width - x) / dx), Math.ceil((height - y) / dy)),
        0,
      )
    : rows(width, height);
  if (unpacked > MAX_UNPACKED) return null;
  return { depth, color, interlaced: interlace === 1, unpacked };
}

type PngHeader = NonNullable<ReturnType<typeof pngHeader>>;

/** The palette and the see-through colors, only as pdfkit draws them right. */
function areColorsFair(header: PngHeader, palettes: Buffer[], clears: Buffer[]) {
  const usesPalette = header.color === PALETTE;
  if (palettes.length !== Number(usesPalette) || clears.length > 1) return false;
  if (palettes.some(({ length }) => length === 0 || length > 768 || length % 3 > 0)) return false;
  if (clears.length === 0) return true;
  // pdfkit mixes up a palette of under 8 bits, or an interlaced picture, with a see-through color.
  return usesPalette ? header.depth === 8 : !header.interlaced;
}

/** Unpacks with a hard cap: stops at the first byte more than the size header allows. */
async function unpacksTo(size: number, packed: Buffer) {
  try {
    return (await unpack(packed, { maxOutputLength: size })).length === size;
  } catch {
    // Cut off, broken, or more than its size allows.
    return false;
  }
}

async function isDrawablePng(file: Buffer) {
  const [first, ...rest] = pngParts(file) ?? [];
  if (first?.type !== "IHDR" || rest.some(({ type }) => type === "IHDR")) return false;
  const header = pngHeader(first.data);
  const dataOf = (type: string) => rest.filter((part) => part.type === type).map((p) => p.data);
  if (!header || !areColorsFair(header, dataOf("PLTE"), dataOf("tRNS"))) return false;
  return unpacksTo(header.unpacked, Buffer.concat(dataOf("IDAT")));
}

/** Baseline, extended and progressive: what a PDF viewer reads. */
const JPG_SIZES = new Set([0xc0, 0xc1, 0xc2]);
/** Other size headers (lossless, arithmetic). c8 and cc are no sizes, but pdfkit takes its size from
 * them; only c4 it skips. */
const isOtherSize = (code: number) => code >= 0xc3 && code <= 0xcf && code !== 0xc4;

/** Starts a run of packed pixels. */
const PIXELS = 0xda;

/** Where the next marker after packed pixels is; ff00 and the restart marks belong to the pixels. */
function afterPixels(file: Buffer, from: number) {
  let at = file.indexOf(0xff, from);
  while (at >= 0) {
    const code = file[at + 1] ?? 0;
    if (code !== 0 && !(code >= 0xd0 && code <= 0xd7)) return at;
    at = file.indexOf(0xff, at + 2);
  }
  return file.length;
}

/** The parts of a JPG up to its end, or null when it is cut off or a part starts anywhere but right
 * after the one before: pdfkit could then find another size than we did. */
function jpgParts(file: Buffer) {
  const parts: { code: number; data: Buffer }[] = [];
  let at = 2;
  while (at + 4 <= file.length) {
    const code = file[at + 1] ?? 0;
    const end = at + 2 + file.readUInt16BE(at + 2);
    if (file[at] !== 0xff || code < 0xc0 || end < at + 4 || end > file.length) return null;
    parts.push({ code, data: file.subarray(at + 4, end) });
    at = code === PIXELS ? afterPixels(file, end) : end;
    if (code === PIXELS && file[at + 1] === 0xd9) return parts;
  }
  return null;
}

/** pdfkit puts a JPG in as it is, so only its parts are read. */
function isDrawableJpg(file: Buffer) {
  const parts = jpgParts(file);
  if (!parts || parts.some(({ code }) => isOtherSize(code))) return false;
  const [size, ...more] = parts.filter(({ code }) => JPG_SIZES.has(code));
  if (!size || size.data.length < 6 || more.length > 0) return false;
  const [depth, , , , , samples = 0] = size.data;
  if (depth !== 8 || ![1, 3, 4].includes(samples)) return false;
  return isFairSize(size.data.readUInt16BE(3), size.data.readUInt16BE(1));
}

/** True when the picture is a whole PNG or JPG of a fair size that pdfkit may draw. */
export async function isDrawable(picture: Uint8Array): Promise<boolean> {
  const file = Buffer.from(picture.buffer, picture.byteOffset, picture.byteLength);
  if (file.subarray(0, 8).equals(PNG_SIGNATURE)) return isDrawablePng(file);
  return file[0] === 0xff && file[1] === 0xd8 && isDrawableJpg(file);
}
