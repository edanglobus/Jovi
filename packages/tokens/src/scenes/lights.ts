// Lights on: a house cut open, with the work in every room. Closed jobs turn on the lights: two rooms
// are always lit, and the last one lights up when nothing is left.
import { FRAMES, partsDone, type SceneDay } from "./scene";
import { at, box, cloud, dot, line, logoS, moon, oval, path, ROUND, stars, sun } from "./shapes";

const LIGHT = {
  wall: "#5DB3AF",
  room: "#BFE3E1",
  floor: "#B0DAD8",
  litRoom: "#FFE7A3",
  litFloor: "#FFDB7D",
  roof: "#2F8F8C",
  pipe: "#4C9F9C",
  litPipe: "#A66A12",
  hill: "#CDEDE6",
  leaves: "#8FD0C5",
  unit: "#FFFFFF",
  glass: "#DCE9FF",
};
const DARK: typeof LIGHT = {
  wall: "#1D5560",
  room: "#123A44",
  floor: "#0F323B",
  litRoom: "#FFD673",
  litFloor: "#FFC247",
  roof: "#2B7682",
  pipe: "#4FA0AB",
  litPipe: "#8A5A12",
  hill: "#0F3039",
  leaves: "#174852",
  unit: "#3F7E89",
  glass: "#FFE3A0",
};
const BLUE = "#2F5BEA";

/** A room's things, on a floor at 0 and a ceiling 40 above it. `thing` is blue or white when lit. */
type Paint = { pipe: string; thing: string; white: string; isLit: boolean };
const pipes = (d: string, color: string, width = 2.4) => line(d, color, width, ROUND);
const lamp = (x: number, { pipe, isLit }: Paint) =>
  pipes(`M${x}-40v8`, pipe, 1.6) +
  path(`M${x - 6}-27l3-6h6l3 6Z`, isLit ? "#F0952A" : pipe) +
  (isLit ? dot(x, -26, 3, "#FFFFFF") : "");

const ROOMS = {
  bed: (paint: Paint) =>
    lamp(24, paint) +
    pipes("M8-3v-16M8-8h32v5", paint.pipe) +
    box(10, -15, 10, 6, paint.white, 2) +
    box(20, -14, 20, 7, paint.thing, 2),
  bath: (paint: Paint) =>
    lamp(30, paint) +
    pipes("M8-14h26v3q0 7-7 7H15q-7 0-7-7Z", paint.isLit ? BLUE : paint.pipe, 2.6) +
    pipes("M12-14v-12q0-3 4-3M13-3v2M29-3v2", paint.pipe),
  heater: (paint: Paint) =>
    box(10, -31, 17, 27, paint.thing, 5) +
    dot(18.5, -13, 3.6, "#FFFFFF", paint.isLit ? {} : { opacity: 0.4 }) +
    pipes("M15-31v-9M22-31v-9M27-10h9v-30", paint.pipe) +
    lamp(44, paint),
  hall: (paint: Paint) =>
    box(10, -29, 17, 29, paint.thing, 1.5) +
    dot(23, -14, 1.7, paint.isLit ? "#FFC24A" : paint.pipe) +
    lamp(38, paint) +
    pipes("M36-6h8M40-6v-8", paint.pipe),
  kitchen: (paint: Paint) =>
    lamp(14, paint) +
    box(6, -15, 34, 15, paint.white, 2) +
    pipes("M12-16h22", paint.pipe, 3) +
    pipes("M28-16v-8q0-4-4-4t-4 4", paint.isLit ? BLUE : paint.pipe, 2.6) +
    pipes("M23-9v4M31-9v4", paint.pipe, 1.8),
};
type Room = keyof typeof ROOMS;

type House = {
  x: number;
  width: number;
  height: number;
  roof: number;
  /** Between two rooms. */
  gap: number;
  floors: readonly (readonly Room[])[];
  /** Room numbers in the order their lights go on, from the top left. */
  order: readonly number[];
};
const WIDE: House = {
  x: 620,
  width: 290,
  height: 86,
  roof: 32,
  gap: 4,
  floors: [
    ["bed", "bath", "heater", "bed"],
    ["hall", "kitchen", "bath", "kitchen"],
  ],
  order: [4, 5, 2, 0, 7, 1, 3, 6],
};
const NARROW: House = {
  x: 250,
  width: 124,
  height: 59,
  roof: 24,
  gap: 2.6,
  floors: [
    ["bed", "bath", "heater"],
    ["hall", "kitchen", "kitchen"],
  ],
  order: [3, 4, 2, 0, 5, 1],
};
const ALWAYS_LIT = 2;

function drawHouse(house: House, ground: number, share: number, colors: typeof LIGHT): string {
  const { x, width, gap, floors, order } = house;
  const top = ground - house.height;
  const lit = new Set(order.slice(0, ALWAYS_LIT + partsDone(share, order.length - ALWAYS_LIT)));
  const height = house.height / floors.length - gap;
  const attic = pipes("M-10-4h20M-8-4v-9h7v9M2-4v-7h8v7", colors.pipe, 1.8);
  const roof = (from: number, to: number, base: number, peak: number, color: string) =>
    path(
      `M${(x + width * from).toFixed(1)} ${base.toFixed(1)}L${x + width / 2} ${(top - house.roof * peak).toFixed(1)}L${(x + width * to).toFixed(1)} ${base.toFixed(1)}Z`,
      color,
    );
  const rooms = floors.flatMap((floor, level) =>
    floor.map((room, index) => {
      const isLit = lit.has(level * floor.length + index);
      const wide = (width - gap * (floor.length + 1)) / floor.length;
      const left = x + gap + index * (wide + gap);
      const ceiling = top + gap / 2 + level * (height + gap * 0.8);
      const paint: Paint = {
        pipe: isLit ? colors.litPipe : colors.pipe,
        thing: isLit ? BLUE : colors.wall,
        white: isLit ? "#FFFFFF" : colors.wall,
        isLit,
      };
      return (
        box(left, ceiling, wide, height, isLit ? colors.litRoom : colors.room) +
        box(
          left,
          ceiling + height * 0.8,
          wide,
          height * 0.2,
          isLit ? colors.litFloor : colors.floor,
        ) +
        at(left, ceiling + height, height / 40, ROOMS[room](paint))
      );
    }),
  );
  return (
    roof(-0.05, 1.05, top, 1, colors.roof) +
    roof(0.2, 0.8, top - gap * 0.6, 0.76, colors.room) +
    at(x + width / 2, top - gap * 0.4, house.roof / 38, attic) +
    box(x, top, width, house.height, colors.wall) +
    rooms.join("")
  );
}

const van = ({ glass }: typeof LIGHT) =>
  path("M-34-4V-28a5 5 0 0 1 5-5H12c6 0 9 3 12 9l3 6c6 1 8 3 8 8v6Z", BLUE) +
  path("M10-28h3c3 0 5 2 7 7H10Z", glass) +
  [-20, 20].map((x) => dot(x, -4, 6, "#16233A") + dot(x, -4, 2.4, "#FFFFFF")).join("") +
  logoS(-21, -32, 0.62);
const tree = ({ wall, leaves }: typeof LIGHT) =>
  box(-1.5, -14, 3, 14, wall) + oval(0, -24, 10, 14, leaves);
const cooler = ({ pipe, unit }: typeof LIGHT) =>
  box(-11, -19, 22, 17, unit, 2.5) +
  dot(0, -10.5, 6, "none", { stroke: pipe, "stroke-width": 1.8 }) +
  pipes("M0-14v7M-3.5-10.5h7", pipe, 1.6) +
  box(-9, -2, 4, 2, pipe) +
  box(5, -2, 4, 2, pipe);

export function drawLightsScene({ isWide, isDark, share }: SceneDay): string {
  const colors = isDark ? DARK : LIGHT;
  const { end, ground } = FRAMES[isWide ? "wide" : "narrow"];
  const trees = (places: readonly (readonly [x: number, scale: number])[]) =>
    places.map(([x, scale]) => at(x, ground, scale, tree(colors))).join("");
  if (!isWide) {
    return (
      (isDark ? moon(238, 76, 0.62) + stars(16, [215, 56], [end, 70], 5) : cloud(248, 78, 0.42)) +
      path(`M150 ${ground}Q250 123 ${end} 131V${ground}Z`, colors.hill) +
      trees([
        [233, 0.62],
        [388, 0.75],
      ]) +
      drawHouse(NARROW, ground, share, colors)
    );
  }
  return (
    (isDark
      ? moon(505, 34, 1) + stars(46, [430, 10], [end, 70], 5)
      : sun(505, 42, 13) + cloud(590, 28, 0.65) + cloud(1070, 26, 0.8)) +
    path(`M380 ${ground}Q560 100 800 116T${end} 98V${ground}Z`, colors.hill) +
    trees([
      [562, 1.1],
      [584, 0.8],
      [975, 1],
      [1100, 1.3],
      [1126, 0.9],
      [1160, 1.15],
    ]) +
    at(505, ground, 0.95, van(colors)) +
    drawHouse(WIDE, ground, share, colors) +
    at(938, ground, 1, cooler(colors))
  );
}
