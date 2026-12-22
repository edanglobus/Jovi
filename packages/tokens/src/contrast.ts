// WCAG 2.x contrast (1.4.3 text 4.5:1, 1.4.11 non-text 3:1). Ratios are cut, never rounded up,
// so 4.499 never passes as 4.5.

export type ContrastPair = {
  foreground: string;
  background: string;
  kind: "text" | "non-text";
};

export type ContrastFailure = {
  foreground: string;
  background: string;
  ratio: number;
  bar: number;
};

const bars = { text: 4.5, "non-text": 3 } as const;

function channel(hex: string, start: number): number {
  const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** Contrast of two "#RRGGBB" colors, cut to 2 places. Order does not matter. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.floor(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

/** The pairs under their bar. `colors` maps a token name ("text/primary") to its hex. */
export function checkContrast(
  pairs: readonly ContrastPair[],
  colors: Record<string, string>,
): ContrastFailure[] {
  const hexOf = (name: string) => {
    const hex = colors[name];
    if (hex === undefined) throw new Error(`Unknown color token ${name}`);
    return hex;
  };
  return pairs.flatMap(({ foreground, background, kind }) => {
    const ratio = contrastRatio(hexOf(foreground), hexOf(background));
    const bar = bars[kind];
    return ratio < bar ? [{ foreground, background, ratio, bar }] : [];
  });
}
