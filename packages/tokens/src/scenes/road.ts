// The S road: the S of our logo as the way to the next job, seen from behind the van. A pin turns
// green for each part of the day's jobs that is closed.
import { FRAMES, partsDone, type SceneDay } from "./scene";
import {
  at,
  box,
  cloud,
  dot,
  line,
  logoS,
  moon,
  oval,
  type Point,
  path,
  poly,
  ROUND,
  stars,
  sun,
} from "./shapes";

const LIGHT = {
  hills: ["#D3EDDC", "#B9E2C9", "#9BD3B2"],
  road: "#FFFFFF",
  dash: "#8FB4F5",
  trunk: "#5FA47D",
  tree: "#6DB48B",
  wall: "#FFFFFF",
  roof: "#5B8DEF",
  window: "#BFD6FF",
  door: "#8FB0F3",
  glass: "#CFE0FF",
} as const;
const DARK = {
  hills: ["#1C5160", "#164352", "#103543"],
  road: "#7FA0B3",
  dash: "#1C3A49",
  trunk: "#0B2530",
  tree: "#0D2A36",
  wall: "#2A6273",
  roof: "#1B4A59",
  window: "#FFCB55",
  door: "#FFCB55",
  glass: "#FFE3A0",
} as const;
type Colors = typeof LIGHT | typeof DARK;

const STEPS = 60;
/** The two bends: `middle` and `swing` across, `top` where it meets the sky, `width` close by. */
const WIDE = { middle: 790, swing: 150, top: 34, width: 34, near: 0.42, drift: 30, slope: 1.25 };
const NARROW = { middle: 316, swing: 62, top: 64, width: 20, near: 0.62, drift: 8, slope: 1.08 };

/** The road's middle from the first card (0) to the hills (STEPS), and how large things are there. */
function roadLine({ middle, swing, top, width, near, drift, slope }: typeof WIDE, ground: number) {
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const far = step / STEPS;
    const close = (1 - far) ** 1.35;
    const bend = Math.sin(far * Math.PI * 2 + 0.15) * swing * (near + (1 - near) * close);
    return {
      x: middle + bend - drift * (close - 0.3),
      y: top + (ground + 6 - top) * (1 - far) ** slope,
      half: ((0.12 + 0.88 * close) * width) / 2,
    };
  });
}

function drawRoad(steps: ReturnType<typeof roadLine>, { road, dash }: Colors, dashWidth: number) {
  const left = steps.map(({ x, y, half }): Point => [x - half * 1.35, y]);
  const right = steps.map(({ x, y, half }): Point => [x + half * 1.35, y]).reverse();
  const widest = steps[0]?.half ?? 1;
  const dashes = steps.flatMap((from, index) => {
    const to = steps[index + 2];
    if (index % 4 !== 2 || !to) return [];
    return line(
      `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
      dash,
      (from.half / widest) * dashWidth,
    );
  });
  return path(poly([...left, ...right]), road) + dashes.join("");
}

const pin = (x: number, y: number, scale: number, isDone: boolean) =>
  at(
    x,
    y,
    scale,
    oval(0, 0, 5, 1.8, "#0E1B2B", { opacity: 0.18 }) +
      path(
        "M0 0C-3-6-10-11-10-18a10 10 0 0 1 20 0C10-11 3-6 0 0Z",
        isDone ? "#12A06E" : "#FFB020",
      ) +
      (isDone ? line("M-4-18l3 3.2 5.4-6", "#FFFFFF", 2.4, ROUND) : dot(0, -18, 3.8, "#FFFFFF")),
  );
const tree = (x: number, y: number, scale: number, { trunk, tree: leaves }: Colors) =>
  at(x, y, scale, box(-1, -6, 2, 6, trunk) + path("M0-26L8-5H-8Z", leaves));
const home = (x: number, y: number, scale: number, { wall, roof, window, door }: Colors) =>
  at(
    x,
    y,
    scale,
    box(-10, -14, 20, 14, wall) +
      path("M-13-13L0-24L13-13Z", roof) +
      box(-6, -10, 5, 5, window, 1) +
      box(2, -10, 5, 10, door, 1),
  );
const van = (x: number, y: number, scale: number, { glass }: Colors) =>
  at(
    x,
    y,
    scale,
    oval(0, 1, 17, 3, "#0E1B2B", { opacity: 0.2 }) +
      box(-14, -4, 6, 5, "#1A2740", 2) +
      box(8, -4, 6, 5, "#1A2740", 2) +
      box(-16, -27, 32, 25, "#2F5BEA", 5) +
      box(-12, -23, 24, 9, glass, 2.5) +
      box(-0.6, -23, 1.2, 19, "#1A36B8") +
      box(-14.5, -9, 4, 3.4, "#FF6B5E", 1) +
      box(10.5, -9, 4, 3.4, "#FF6B5E", 1) +
      logoS(3.6, -13.6, 0.3),
  );

function wideLand(colors: Colors, isDark: boolean, end: number, ground: number) {
  const [far, middle, near] = colors.hills;
  const sky = isDark
    ? moon(560, 34, 1) + stars(46, [330, 10], [end, 70], 7)
    : sun(560, 40, 13) + cloud(1010, 28, 0.9) + cloud(660, 26, 0.6);
  const trees = [
    [520, 122, 1],
    [538, 126, 0.8],
    [618, 118, 0.7],
    [1026, 86, 0.8],
    [1090, 96, 1.1],
    [1112, 100, 0.8],
    [1150, 112, 1.3],
  ] as const;
  return (
    sky +
    path(`M330 ${ground}C499 ${ground} 620 38 790 36S1056 68 ${end} 40V${ground}Z`, far) +
    path(`M390 ${ground}C626 128 730 74 910 68S${end} 78 ${end} 74V${ground}Z`, middle) +
    path(`M530 ${ground}Q770 90 ${end} 116V${ground}Z`, near) +
    trees.map(([x, y, scale]) => tree(x, y, scale, colors)).join("") +
    home(585, 120, 1.15, colors) +
    home(680, 84, 0.75, colors) +
    home(1000, 86, 0.95, colors)
  );
}

function narrowLand(colors: Colors, isDark: boolean, end: number, ground: number) {
  const [far, middle, near] = colors.hills;
  const sky = isDark
    ? moon(232, 72, 0.7) + stars(18, [180, 56], [end, 74], 7)
    : cloud(262, 72, 0.55) + cloud(368, 64, 0.42);
  return (
    sky +
    path(`M150 ${ground}C199 ${ground} 246 68 316 66S373 86 ${end} 72V${ground}Z`, far) +
    path(`M190 ${ground}C235 141 296 92 356 88S${end} 98 ${end} 94V${ground}Z`, middle) +
    path(`M220 ${ground}Q316 113 ${end} 135V${ground}Z`, near) +
    tree(252, 140, 0.55, colors) +
    tree(262, 120, 0.45, colors) +
    tree(388, 98, 0.5, colors) +
    tree(384, 142, 0.9, colors) +
    home(374, 96, 0.55, colors)
  );
}

export function drawRoadScene({ isWide, isDark, share }: SceneDay): string {
  const colors = isDark ? DARK : LIGHT;
  const { end, ground } = FRAMES[isWide ? "wide" : "narrow"];
  const steps = roadLine(isWide ? WIDE : NARROW, ground);
  const place = (part: number) => steps[Math.round(part * STEPS)] ?? { x: 0, y: 0 };
  // From the nearest stop to the last one.
  const pins = isWide
    ? ([
        [place(0.44), 42, 2, 1.05],
        [place(0.7), -24, 1, 0.75],
        [place(0.97), 0, 0, 0.55],
      ] as const)
    : ([
        [place(0.44), 19, 3, 0.7],
        [place(0.7), -9, 1, 0.55],
        [place(0.97), 0, 0, 0.44],
      ] as const);
  const done = partsDone(share, pins.length);
  const start = place(0.13);
  return (
    (isWide ? wideLand : narrowLand)(colors, isDark, end, ground) +
    drawRoad(steps, colors, isWide ? 3.2 : 2.2) +
    pins
      .map(([stop, right, down, scale], index) =>
        pin(stop.x + right, stop.y + down, scale, index < done),
      )
      .reverse()
      .join("") +
    van(start.x + (isWide ? -4 : 0), start.y + 2, isWide ? 1.05 : 0.72, colors)
  );
}
