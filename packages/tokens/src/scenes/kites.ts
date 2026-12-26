// Kites and stars: tool kites by day. In Dark the same tools are star pictures.
import { FRAMES, type SceneDay } from "./scene";
import {
  at,
  cloud,
  dot,
  dots,
  line,
  moon,
  type Point,
  path,
  sameNumbers,
  stars,
  sun,
} from "./shapes";
import { type Tool, type ToolColors, tools } from "./tools";

type Kite = {
  tool: Tool;
  x: number;
  y: number;
  scale: number;
  turn: number;
  /** Where its string leaves the picture. */
  hand: Point;
  colors: ToolColors;
};
const COLORS = {
  wrench: ["#2F5BEA", "#1A36B8", "#FFFFFF"],
  hammer: ["#F0952A", "#E2553F", "#FFFFFF"],
  bulb: ["#FFD25E", "#7562D2", "#FFFFFF"],
  key: ["#12A06E", "#0B7A55", "#FFFFFF"],
  screwdriver: ["#E2553F", "#5A6B86", "#FFC2B5"],
} as const;
const kite = (
  tool: keyof typeof COLORS,
  x: number,
  y: number,
  scale: number,
  turn: number,
  hand: Point,
): Kite => ({ tool, x, y, scale, turn, hand, colors: COLORS[tool] });

const WIDE = [
  kite("wrench", 560, 88, 0.62, -28, [640, 150]),
  kite("hammer", 668, 78, 0.66, -24, [760, 150]),
  kite("bulb", 776, 84, 0.68, 14, [850, 150]),
  kite("key", 890, 80, 0.62, 34, [950, 150]),
  kite("screwdriver", 1000, 92, 0.62, -32, [1062, 150]),
];
const NARROW = [
  kite("wrench", 276, 116, 0.42, -28, [318, 160]),
  kite("hammer", 322, 108, 0.46, -22, [362, 160]),
  kite("bulb", 368, 98, 0.46, 14, [398, 150]),
];

/** String, tail with three bows, and the tool. */
function drawKite({ tool, x, y, scale, turn, hand, colors }: Kite): string {
  const size = scale / 0.62;
  const tail = [1, 2, 3].map(
    (bow): Point => [x + ((bow % 2 ? 3 : -3) - bow * 4) * size, y + (bow * 8 + 3) * size],
  );
  const [first, , last] = tail.map((point) => point.map((part) => part.toFixed(1)).join(" "));
  const bows = tail.map(([left, top]) =>
    at(left, top, size, path("M0 0l-5-3v6ZM0 0l5-3v6Z", colors[1])),
  );
  return (
    line(`M${x} ${y}Q${x + (hand[0] - x) / 4} ${hand[1] - 6} ${hand.join(" ")}`, "#5B7FB5", 0.9, {
      opacity: 0.75,
    }) +
    line(`M${x} ${y}Q${x - 6 * size} ${y + 8 * size} ${first}T${last}`, colors[0], 1.5 * size) +
    bows.join("") +
    at(x, y, scale, tools[tool](colors), turn)
  );
}

/** The lines of each star picture, in a 100 px box. */
const STAR_PICTURES: Record<string, readonly (readonly Point[])[]> = {
  hammer: [
    [
      [50, 100],
      [50, 62],
      [50, 24],
    ],
    [
      [18, 24],
      [50, 18],
      [80, 20],
      [94, 36],
    ],
  ],
  wrench: [
    [
      [50, 96],
      [50, 70],
      [50, 44],
    ],
    [
      [30, 12],
      [28, 32],
      [50, 44],
      [72, 32],
      [70, 12],
    ],
  ],
  key: [
    [
      [50, 100],
      [50, 72],
      [50, 46],
      [30, 34],
      [32, 12],
      [50, 4],
      [68, 12],
      [70, 34],
      [50, 46],
    ],
    [
      [50, 96],
      [70, 96],
    ],
    [
      [50, 80],
      [66, 80],
    ],
  ],
  house: [
    [
      [20, 96],
      [20, 48],
      [50, 14],
      [80, 48],
      [80, 96],
      [20, 96],
    ],
    [
      [50, 96],
      [50, 68],
    ],
  ],
  bulb: [
    [
      [40, 72],
      [24, 46],
      [30, 18],
      [50, 8],
      [70, 18],
      [76, 46],
      [60, 72],
      [40, 72],
    ],
    [
      [42, 86],
      [58, 86],
    ],
  ],
};
type StarPlace = readonly [name: string, x: number, y: number, scale: number, turn: number];
const WIDE_STARS: readonly StarPlace[] = [
  ["wrench", 462, 14, 0.92, 38],
  ["house", 586, 28, 0.86, -4],
  ["hammer", 700, 16, 0.94, -24],
  ["bulb", 820, 22, 0.86, 12],
  ["key", 926, 22, 0.8, 50],
];
const NARROW_STARS: readonly StarPlace[] = [
  ["wrench", 234, 84, 0.52, 38],
  ["hammer", 290, 78, 0.6, -22],
  ["house", 346, 60, 0.44, 6],
];

function drawStarPicture([name, x, y, scale, turn]: StarPlace, isWide: boolean): string {
  const lines = STAR_PICTURES[name] ?? [];
  // A corner two lines share is one star.
  const points = [...new Map(lines.flat().map((point) => [point.join(), point])).values()];
  const radius = (isWide ? 2.4 : 1.9) / scale;
  const joined = lines.map((one) =>
    line(
      one.map((point, index) => `${index ? "L" : "M"}${point.join(" ")}`).join(""),
      "#8FB4FF",
      1.1 / scale,
      {
        opacity: 0.6,
      },
    ),
  );
  const drawing =
    joined.join("") +
    points
      .map(([left, top], index) => {
        const size = index % 3 ? radius * 0.7 : radius;
        return (
          dot(left, top, size * 2.4, "#BFD3FF", { opacity: 0.22 }) +
          dot(left, top, size, index % 4 === 1 ? "#FFE3A0" : "#FFFFFF")
        );
      })
      .join("");
  return `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${turn} 50 50)">${drawing}</g>`;
}

/** A low bank of clouds the first card rests on. It rises slowly beside the words. */
function cloudBank(isWide: boolean, isDark: boolean, end: number, ground: number): string {
  const next = sameNumbers(21);
  const [from, gap, small, more, rise] = isWide ? [420, 26, 13, 9, 160] : [214, 16, 8, 6, 70];
  const color = isDark ? "#22347A" : "#FFFFFF";
  let bank = "";
  for (let x = from; x < end + 10; x += gap) {
    const radius = small + next() * more * Math.min(1, (x - from + gap) / rise);
    bank += dots([[x, ground + small / 2]], radius, color);
  }
  return `<g opacity="0.85">${bank}</g>`;
}

export function drawKitesScene({ isWide, isDark }: SceneDay): string {
  const { end, ground } = FRAMES[isWide ? "wide" : "narrow"];
  const bank = cloudBank(isWide, isDark, end, ground);
  if (isDark) {
    const sky = isWide
      ? stars(80, [330, 10], [end, 130], 3) + moon(1086, 30, 0.8)
      : stars(34, [205, 56], [end, 135], 3);
    const pictures = isWide ? WIDE_STARS : NARROW_STARS;
    return sky + pictures.map((one) => drawStarPicture(one, isWide)).join("") + bank;
  }
  const sky = isWide
    ? sun(470, 48, 13) +
      cloud(560, 36, 0.7) +
      cloud(700, 100, 0.6) +
      cloud(838, 30, 0.75) +
      cloud(960, 112, 0.6) +
      cloud(1086, 24, 0.8)
    : sun(344, 74, 7) + cloud(352, 124, 0.42);
  return sky + (isWide ? WIDE : NARROW).map(drawKite).join("") + bank;
}
