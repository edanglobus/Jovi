// Makes an 8 bit copy of a see-through PNG with 16 colors or fewer (B784): pdfkit 0.21 draws it right
// at 8 bits only. The file is not trusted: anything odd answers null, nothing here throws.

export interface FewColors {
  width: number;
  height: number;
  /** Bits per pixel: 1, 2 or 4. */
  depth: number;
  /** How many colors the palette has. */
  colors: number;
}

/** What a PNG row filter took away from a byte, or null for a filter that does not exist. */
function takenAway(filter: number, left: number, up: number, corner: number) {
  if (filter === 0) return 0;
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  if (filter !== 4) return null;
  const toLeft = Math.abs(up - corner);
  const toUp = Math.abs(left - corner);
  const toCorner = Math.abs(left + up - 2 * corner);
  if (toLeft <= toUp && toLeft <= toCorner) return left;
  return toUp <= toCorner ? up : corner;
}

/** One row without its filter byte and filter, or null for an unknown filter. */
function plainRow(filtered: Buffer, above: Buffer) {
  const filter = filtered[0] ?? 0;
  const row = Buffer.alloc(above.length);
  for (let x = 0; x < row.length; x++) {
    const taken = takenAway(filter, row[x - 1] ?? 0, above[x] ?? 0, above[x - 1] ?? 0);
    if (taken === null) return null;
    row[x] = (filtered[x + 1] ?? 0) + taken;
  }
  return row;
}

/** Unpacked rows with one byte per pixel and no filter, or null when a row or a pixel is not sound.
 * `rows` must be as long as the size says. */
export function oneBytePerPixel(rows: Buffer, { width, height, depth, colors }: FewColors) {
  const rowSize = Math.ceil((width * depth) / 8);
  const pixels = Buffer.alloc((width + 1) * height);
  let above: Buffer = Buffer.alloc(rowSize);
  for (let y = 0; y < height; y++) {
    const from = y * (rowSize + 1);
    const row = plainRow(rows.subarray(from, from + rowSize + 1), above);
    if (!row) return null;
    // Each row starts with a filter byte: 0, no filter.
    const to = y * (width + 1) + 1;
    for (let x = 0; x < width; x++) {
      const bit = x * depth;
      const color = ((row[bit >> 3] ?? 0) >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
      if (color >= colors) return null;
      pixels[to + x] = color;
    }
    above = row;
  }
  return pixels;
}
