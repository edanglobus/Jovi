// What every scene is told, and where it draws.
import type { Look } from "../colors-for";

export const SCENES = ["road", "workshop", "town", "lights", "kites", "close"] as const;
export type Scene = (typeof SCENES)[number];

/** `wide`: beside a web page's title. `narrow`: beside a phone's. Two drawings, never one stretched. */
export type SceneSize = "wide" | "narrow";

export type SceneDay = {
  isWide: boolean;
  isDark: boolean;
  /** The part of the day's jobs that is done or canceled, 0 to 1. */
  share: number;
  /** The mascot stands in the scene. */
  hasMascot: boolean;
};

export type SceneToDraw = Omit<SceneDay, "isWide" | "isDark"> & {
  scene: Scene;
  size: SceneSize;
  look: Look;
};

/**
 * `start`: the first x the title's words leave free. `lead`: how far soft ground (a hill, clouds) runs
 * on under the words. `end`: the page's end. `ground`: the first card's top.
 */
export const FRAMES = {
  wide: { start: 430, lead: 100, end: 1176, ground: 134 },
  narrow: { start: 226, lead: 76, end: 393, ground: 147 },
} as const;

/** How many of `count` parts show the share: one as soon as a job is closed, all only at the end. */
export function partsDone(share: number, count: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return count;
  return Math.max(1, Math.floor(share * count));
}
