// The pictures behind Today's title (spec 2026-12-26-1800-more-backgrounds): one drawing for the web and
// the phone, as SVG text. Decoration, so their colors are their own and not semantic.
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

/** From top to bottom, behind the drawing. The bottom color runs on into `bg/page` under the first card. */
export const sceneSkies: Record<Scene, Record<Look, readonly [top: string, bottom: string]>> = {
  road: { light: ["#BFE3FF", "#FFF1D6"], dark: ["#071A2C", "#17405A"] },
  workshop: { light: ["#FFD8C0", "#FFE9DA"], dark: ["#2A1712", "#4A2A1E"] },
  town: { light: ["#D5CCFF", "#FFE6DE"], dark: ["#110C2C", "#3B2A70"] },
  lights: { light: ["#B4E6E4", "#E9F8F3"], dark: ["#04191F", "#0F3B44"] },
  kites: { light: ["#A9D0FF", "#E6F2FF"], dark: ["#060A24", "#1B2A66"] },
  close: { light: ["#FFDD7E", "#FFF0C2"], dark: ["#0A1A4A", "#1E3F9E"] },
};

/** The drawing's box in px. `lead`: the part before the title's words end, for soft ground only. */
export const sceneBox = (size: SceneSize) => {
  const { start, lead, end, ground } = FRAMES[size];
  return { width: end - start + lead, height: ground, lead };
};

/**
 * What must be free beside the words, from the drawing's start in px, or the scene is only its sky:
 * its main part is then never cut or under a button: he, or what the first closed job changes. The rest may
 * run on under the buttons.
 */
export const sceneNeeds: Record<Scene, Record<SceneSize, number>> = {
  road: { wide: 430, narrow: 158 },
  workshop: { wide: 385, narrow: 158 },
  town: { wide: 340, narrow: 158 },
  lights: { wide: 420, narrow: 158 },
  kites: { wide: 340, narrow: 158 },
  close: { wide: 430, narrow: 158 },
};

/**
 * Where the mascot stands, in px from the drawing's start. `ground`: the part of his picture's height that
 * is at the first card. Only these scenes have him.
 */
export const sceneMascots = {
  workshop: {
    pose: "lean",
    ground: 0.89,
    wide: { start: 242, size: 136 },
    narrow: { start: 59, size: 100 },
  },
  // Only from his handle to his eyes: the rest of him is behind the first card.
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
