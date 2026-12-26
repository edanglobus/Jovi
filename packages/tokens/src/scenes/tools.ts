// The tools of any service business, each standing on 0,0 and about 100 high. `main`, `metal` and
// `mark` are its three colors, so one drawing is a tool, a house of Tool town and a kite.
import { box, dot, line, path, ROUND } from "./shapes";

export type ToolColors = readonly [main: string, metal: string, mark: string];
const WRENCH =
  "M-6-66V-14a14 14 0 1 0 12 0V-66a20 20 0 0 0 9-34l-6-1v17l-9 5-9-5v-17l-6 1a20 20 0 0 0 9 34Z";

export const tools = {
  screwdriver: ([main, metal, mark]: ToolColors) =>
    box(-3, -100, 6, 44, metal, 1) +
    path("M-5-100h10l-2-7h-6Z", metal) +
    path("M-9-58h18l3 10v38a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10v-38Z", main) +
    box(-7, -44, 3.4, 34, mark, 1.7) +
    box(3.6, -44, 3.4, 34, mark, 1.7),
  hammer: ([main, metal, mark]: ToolColors) =>
    box(-5, -78, 10, 78, main, 4) +
    box(-5, -30, 10, 30, mark, 4) +
    path("M-24-98h36c10 0 16 5 19 14l-9 1c-3-4-6-5-11-5v10h-35Z", metal) +
    box(-30, -101, 9, 26, metal, 3),
  wrench: ([main, metal, mark]: ToolColors) =>
    path(WRENCH, main) + dot(0, -2, 5.5, mark) + box(-1.6, -60, 3.2, 40, metal, 1.6),
  brush: ([main, metal, mark]: ToolColors) =>
    path("M-15-74h30V-88c-2-8-6-6-7-13-3 5-5 2-8 0-3 3-6 0-8 0 0 6-6 5-7 13Z", metal) +
    box(-17, -76, 34, 18, mark, 2) +
    path("M-13-58h26c0 12-7 13-7 24V-8a6 6 0 0 1-12 0V-34c0-11-7-12-7-24Z", main),
  tape: ([main, metal, mark]: ToolColors) =>
    path("M-30-52a14 14 0 0 1 14-14H14a18 18 0 0 1 18 18V0h-62Z", main) +
    dot(0, -32, 20, mark) +
    dot(0, -32, 9, metal) +
    box(32, -8, 16, 6, mark) +
    box(46, -10, 4, 12, metal, 1),
  bulb: ([main, metal, mark]: ToolColors) =>
    path("M-10-26c0-12-14-18-14-38a24 24 0 0 1 48 0c0 20-14 26-14 38Z", main) +
    box(-10, -24, 20, 7, metal, 2) +
    box(-10, -15, 20, 7, metal, 2) +
    box(-7, -6, 14, 6, metal, 2) +
    line("M-8-62l4 12 4-12 4 12 4-12M-4-50v22M4-50v22", mark, 2.4, ROUND),
  key: ([main]: ToolColors) =>
    line("M0-95a15 15 0 1 0 .1 0Z", main, 10) +
    box(-5, -64, 10, 62, main, 3) +
    box(4, -22, 14, 8, main, 2) +
    box(4, -8, 10, 8, main, 2),
  plunger: ([main, metal, mark]: ToolColors) =>
    box(-3.5, -92, 7, 60, metal, 3.5) +
    path("M-24 0c0-20 8-32 24-32S24-20 24 0Z", main) +
    box(-26, -6, 52, 6, mark, 3),
  spray: ([main, metal, mark]: ToolColors) =>
    path("M-15-4V-48c0-9 9-9 9-20H7c0 11 9 11 9 20V-4a4 4 0 0 1-4 4h-23a4 4 0 0 1-4-4Z", main) +
    box(-7, -80, 15, 12, metal, 2) +
    path("M-20-96H8c6 0 8 6 8 14H0c0-4-3-5-6-5h-14Z", metal) +
    box(-9, -36, 18, 20, mark, 3),
};
export type Tool = keyof typeof tools;

/** Where a tool hangs when it is not there. */
export const wrenchOutline = (color: string) =>
  line(WRENCH, color, 4, { "stroke-dasharray": "7 6" });
