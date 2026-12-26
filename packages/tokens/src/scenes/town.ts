// Tool town: a small city where the buildings are tools. In Dark their windows are lit.
import { FRAMES, type SceneDay } from "./scene";
import { at, box, cloud, dot, moon, path, stars, sun } from "./shapes";
import { type Tool, type ToolColors, tools } from "./tools";

const LIGHT = {
  far: ["#CFC4F8", "#DCD3FB"],
  walls: ["#A594F0", "#8E7BE4", "#B9ACF5"],
  tops: "#7562D2",
  trim: "#6A56C8",
  window: "#FFFFFF",
  door: "#5A47B8",
  pink: "#F58CA0",
  amber: "#FFB84A",
  bulb: "#FFF0BE",
  ground: "#E2D9FB",
} as const;
const DARK = {
  far: ["#2C2160", "#251B54"],
  walls: ["#5A47B8", "#4A3AA0", "#6A55CC"],
  tops: "#8C7BE0",
  trim: "#3A2C86",
  window: "#FFCB55",
  door: "#1C1444",
  pink: "#C45E86",
  amber: "#E0983A",
  bulb: "#FFDC7C",
  ground: "#1E1548",
} as const;
type Colors = typeof LIGHT | typeof DARK;

/** Windows of each building, on the tool's own 100 px; `true` is one with nobody in. */
const WINDOWS: Record<Tool, readonly (readonly [x: number, y: number, isEmpty?: boolean])[]> = {
  screwdriver: [
    [-2.5, -50],
    [-2.5, -38, true],
    [-2.5, -26],
  ],
  hammer: [
    [-2.5, -66],
    [-2.5, -54],
    [-2.5, -42, true],
    [-14, -94],
    [-4, -94, true],
    [6, -94],
  ],
  brush: [
    [-12, -70],
    [-2.5, -70, true],
    [7, -70],
    [-2.5, -46],
    [-2.5, -34],
  ],
  tape: [
    [-24, -14],
    [-14, -14, true],
    [17, -14],
  ],
  plunger: [
    [-13, -18],
    [8, -18],
  ],
  spray: [
    [-10, -52],
    [1, -52, true],
  ],
  wrench: [],
  bulb: [],
  key: [],
};
const DOORS: Partial<Record<Tool, number>> = {
  screwdriver: 0,
  hammer: 0,
  brush: 0,
  tape: 6,
  plunger: 0,
  spray: 0,
};

const colorsOf = (tool: Tool, { walls, tops, trim, window, pink, amber, bulb }: Colors) => {
  const [first, second, third] = walls;
  const all: Record<Tool, ToolColors> = {
    screwdriver: [first, tops, trim],
    hammer: [second, pink, trim],
    wrench: [third, trim, window],
    brush: [first, amber, tops],
    tape: [second, amber, trim],
    bulb: [bulb, tops, amber],
    key: [amber, tops, trim],
    plunger: [pink, tops, trim],
    spray: [third, pink, window],
  };
  return all[tool];
};

function building(tool: Tool, colors: Colors): string {
  const door = DOORS[tool];
  const windows = WINDOWS[tool].map(([x, y, isEmpty]) =>
    box(x, y, 5, 6, colors.window, 1, isEmpty ? { opacity: 0.4 } : {}),
  );
  return (
    tools[tool](colorsOf(tool, colors)) +
    windows.join("") +
    (door === undefined
      ? ""
      : box(door - 3.5, -11, 7, 11, colors.door, 3) + dot(door + 1.6, -5.5, 0.7, colors.window))
  );
}

type Row = readonly (readonly [tool: Tool, x: number, scale: number])[];
const WIDE: { far: Row; near: Row } = {
  far: [
    ["bulb", 610, 0.62],
    ["screwdriver", 690, 0.68],
    ["tape", 760, 0.62],
    ["hammer", 850, 0.68],
    ["brush", 940, 0.62],
    ["plunger", 1040, 0.43],
    ["plunger", 1130, 0.37],
  ],
  // Low ones where New job stands.
  near: [
    ["tape", 520, 0.7],
    ["brush", 580, 0.95],
    ["plunger", 636, 0.75],
    ["screwdriver", 684, 1.08],
    ["bulb", 734, 0.78],
    ["hammer", 796, 1.05],
    ["spray", 854, 0.86],
    ["wrench", 906, 1],
    ["tape", 966, 0.8],
    ["brush", 1012, 0.62],
    ["tape", 1056, 0.42],
    ["plunger", 1092, 0.4],
    ["tape", 1126, 0.34],
    ["screwdriver", 1160, 0.8],
  ],
};
const NARROW: typeof WIDE = {
  far: [
    ["screwdriver", 262, 0.6],
    ["bulb", 300, 0.6],
    ["hammer", 338, 0.6],
    ["wrench", 378, 0.6],
  ],
  near: [
    ["tape", 246, 0.44],
    ["brush", 280, 0.66],
    ["screwdriver", 310, 0.8],
    ["bulb", 335, 0.5],
    ["hammer", 364, 0.74],
    ["spray", 391, 0.5],
  ],
};

function townSky(isWide: boolean, isDark: boolean, end: number) {
  if (isWide) {
    return isDark
      ? moon(545, 34, 1) + stars(50, [430, 10], [end, 80], 11)
      : sun(545, 42, 13) + cloud(640, 24, 0.6) + cloud(1050, 30, 0.8);
  }
  return isDark
    ? moon(262, 78, 0.7) + stars(20, [215, 56], [end, 90], 11)
    : cloud(258, 76, 0.45) + cloud(372, 62, 0.34);
}

export function drawTownScene({ isWide, isDark }: SceneDay): string {
  const colors = isDark ? DARK : LIGHT;
  const { end, ground } = FRAMES[isWide ? "wide" : "narrow"];
  const { far, near } = isWide ? WIDE : NARROW;
  const [wall, trim] = colors.far;
  const hill = isWide
    ? `M400 ${ground}Q520 120 700 127T${end} 125V${ground}Z`
    : `M160 ${ground}Q230 138 300 143T${end} 141V${ground}Z`;
  return (
    townSky(isWide, isDark, end) +
    far.map(([tool, x, scale]) => at(x, ground, scale, tools[tool]([wall, wall, trim]))).join("") +
    path(hill, colors.ground) +
    near.map(([tool, x, scale]) => at(x, ground, scale, building(tool, colors))).join("")
  );
}
