// The pictures behind a page (specs 2026-12-26-1800-more-backgrounds, 2026-12-28-1000-full-page-backgrounds): one
// drawing for the web and the phone, as SVG text. Decoration, so their colors are their own and not semantic.
import type { Look } from "../colors-for";
import { drawCloseScene } from "./close";
import { drawKitesScene } from "./kites";
import { drawLightsScene } from "./lights";
import { drawRoadScene } from "./road";
import { FRAMES, type Scene, type SceneDay, type SceneSize, type SceneToDraw } from "./scene";
import { drawTownScene } from "./town";
import { drawWorkshopScene } from "./workshop";

const DRAW: Record<Scene, (day: SceneDay) => string> = {
  road: drawRoadScene,
  workshop: drawWorkshopScene,
  town: drawTownScene,
  lights: drawLightsScene,
  kites: drawKitesScene,
  close: drawCloseScene,
};

/** From the page's top to where the drawing stands. */
export const sceneSkies: Record<Scene, Record<Look, readonly [top: string, bottom: string]>> = {
  road: { light: ["#BFE3FF", "#FFF1D6"], dark: ["#071A2C", "#17405A"] },
  workshop: { light: ["#FFD8C0", "#FFE9DA"], dark: ["#2A1712", "#4A2A1E"] },
  town: { light: ["#D5CCFF", "#FFE6DE"], dark: ["#110C2C", "#3B2A70"] },
  lights: { light: ["#B4E6E4", "#E9F8F3"], dark: ["#04191F", "#0F3B44"] },
  kites: { light: ["#A9D0FF", "#E6F2FF"], dark: ["#060A24", "#1B2A66"] },
  close: { light: ["#FFDD7E", "#FFF0C2"], dark: ["#0A1A4A", "#1E3F9E"] },
};

/** The drawing's box in px. `lead`: its start, with soft ground only: out of the page. */
export const sceneBox = (size: SceneSize) => {
  const { start, lead, end, ground } = FRAMES[size];
  return { width: end - start + lead, height: ground, lead };
};

/** The color a drawing stands on, from its bottom to the screen's end. */
export const sceneGrounds: Record<Scene, Record<Look, string>> = {
  road: { light: "#9BD3B2", dark: "#103543" },
  workshop: { light: "#FFE9DA", dark: "#4A2A1E" },
  town: { light: "#E2D9FB", dark: "#1E1548" },
  lights: { light: "#CDEDE6", dark: "#0F3039" },
  kites: { light: "#FBFDFF", dark: "#203277" },
  // He looks out from behind the screen's end.
  close: { light: "#FFF0C2", dark: "#1E3F9E" },
};

/**
 * Where the mascot stands, in px from the drawing's `lead`. `ground`: the part of his picture's height that
 * is over the ground. Only these scenes have him.
 */
export const sceneMascots = {
  workshop: {
    pose: "lean",
    ground: 0.89,
    wide: { start: 242, size: 136 },
    narrow: { start: 59, size: 100 },
  },
  // Only from his handle to his eyes: the rest of him is under the page's end.
  close: {
    pose: "peek",
    ground: 0.452,
    wide: { start: 66, size: 504 },
    narrow: { start: -70, size: 360 },
  },
} as const;

/** One scene as an SVG with a clear background. */
export function drawScene({ scene, size, look, share, hasMascot }: SceneToDraw): string {
  const { start, lead, ground } = FRAMES[size];
  const { width, height } = sceneBox(size);
  const drawing = DRAW[scene]({
    isWide: size === "wide",
    isDark: look === "dark",
    share,
    hasMascot,
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${start - lead} 0 ${width} ${ground}" fill="none">${drawing}</svg>`;
}
