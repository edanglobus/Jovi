// The workshop: every tool in its place on the wall. The mascot has the wrench, so its place is empty;
// without him it hangs there.
import { FRAMES, type SceneDay } from "./scene";
import { at, box, dot, dots, faded, type Point, path } from "./shapes";
import { type Tool, type ToolColors, tools, wrenchOutline } from "./tools";

const LIGHT = {
  hole: "#F2BFA0",
  bench: "#D58F62",
  benchTop: "#E9AE86",
  outline: "#E9A985",
  handle: "#E2794A",
  metal: "#8C9BB3",
  dark: "#B9552B",
  label: "#FFFFFF",
  bulb: "#FFF3C9",
};
const DARK: typeof LIGHT = {
  hole: "#5B3526",
  bench: "#6B3D28",
  benchTop: "#8A5237",
  outline: "#7A4833",
  handle: "#C96F45",
  metal: "#A9B4C6",
  dark: "#8E4526",
  label: "#FFE9BF",
  bulb: "#FFE08A",
};
const SHADOW: ToolColors = ["#0E1B2B", "#0E1B2B", "#0E1B2B"];
type Hung = readonly [tool: Tool, x: number, y: number, scale: number, colors: ToolColors];

const hang = ([tool, x, y, scale, colors]: Hung) =>
  at(
    x,
    y,
    scale,
    faded(0.28, `<g transform="translate(4 4)">${tools[tool](SHADOW)}</g>`) + tools[tool](colors),
  );

/** The board's holes; the first columns fade in, so the wall has no hard edge beside the words. */
function holes(
  start: number,
  end: number,
  top: number,
  bottom: number,
  gap: number,
  color: string,
) {
  const columns: string[] = [];
  for (let x = end - 6, left = 0; x > start; x -= gap) {
    const rows: Point[] = [];
    for (let y = top; y < bottom - 4; y += gap) rows.push([x, y]);
    left = Math.min(1, (x - start) / (gap * 4));
    columns.push(dots(rows, gap / 12.7, color, left < 1 ? { opacity: left } : {}));
  }
  return columns.join("");
}

function lamp(
  x: number,
  isWide: boolean,
  bench: number,
  { handle, benchTop, metal }: typeof LIGHT,
) {
  const light = isWide
    ? `M${x - 14} 12L${x - 130} ${bench}H${x + 130}L${x + 14} 12Z`
    : `M${x - 8} 56L${x - 66} ${bench}H${x + 66}L${x + 8} 56Z`;
  // On a phone the clock and battery are above it: it hangs from a bar of its own.
  const holder = isWide
    ? box(-1, -40, 2, 34, metal)
    : box(-34, -8, 68, 3, benchTop, 1.5) + box(-1, -6, 2, 5, metal);
  return (
    `<defs><linearGradient id="lamp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD98A" stop-opacity="0.5"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0.04"/></linearGradient></defs>` +
    path(light, "url(#lamp)") +
    at(
      x,
      isWide ? 14 : 57,
      isWide ? 1 : 0.6,
      holder + path("M-18 0C-16-12-8-12 0-12S16-12 18 0Z", handle) + dot(0, 1, 4, "#FFE9A8"),
    )
  );
}

export function drawWorkshopScene({ isWide, isDark, hasMascot }: SceneDay): string {
  const colors = isDark ? DARK : LIGHT;
  const { handle, metal, dark, label, bulb } = colors;
  const { start, end, ground } = FRAMES[isWide ? "wide" : "narrow"];
  const bench = ground - (isWide ? 14 : 9);
  const blue: ToolColors = [isDark ? "#4F7BE8" : "#2F5BEA", metal, "#1A36B8"];
  const brush: ToolColors = [dark, "#FFC24A", metal];
  const wrench: ToolColors = [metal, dark, label];
  const [x, y, scale] = isWide ? ([655, 103, 0.72] as const) : ([278, 130, 0.52] as const);
  const hung: Hung[] = isWide
    ? [
        ["hammer", 500, 104, 0.72, [handle, metal, dark]],
        ["screwdriver", 552, 102, 0.66, blue],
        ["brush", 602, 104, 0.7, brush],
        ["spray", 826, bench, 0.62, ["#FFC24A", blue[0], label]],
        ["key", 876, 96, 0.62, ["#F0A42A", metal, dark]],
        ["tape", 928, bench, 0.62, ["#FFC24A", handle, "#2B3B55"]],
        ["bulb", 990, bench, 0.6, [bulb, metal, "#F0A42A"]],
        ["plunger", 1160, bench, 0.75, [handle, metal, dark]],
      ]
    : [
        ["screwdriver", 247, 128, 0.46, blue],
        ["brush", 384, 126, 0.5, brush],
      ];
  return (
    holes(start, end, isWide ? 10 : 14, bench, isWide ? 19 : 14.5, colors.hole) +
    (hasMascot
      ? at(x, y, scale, wrenchOutline(colors.outline))
      : hang(["wrench", x, y, scale, wrench])) +
    hung.map(hang).join("") +
    (isDark ? lamp(isWide ? 740 : 334, isWide, bench, colors) : "") +
    box(start - (isWide ? 20 : 0), bench, end, ground - bench + 1, colors.bench) +
    box(start - (isWide ? 26 : 3), bench, end, isWide ? 5 : 3.5, colors.benchTop, 2)
  );
}
