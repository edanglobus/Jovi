// The Servlex mark as a line that ends at a dot, for both doors (B895): Today's blue card and a closed
// job draw how far something is with it. Drawn in design/v4/servlex-look.
export const LOGO_LINE = {
  viewBox: "8.6 6.4 20 22.6",
  /** From the bottom left up to the top, so it fills the way a day goes. */
  path: "M11.4 26.4h9.2a4.2 4.2 0 0 0 0-8.4h-5.2a4.2 4.2 0 0 1 0-8.4h3.2",
  /** The path's three straight parts and two half circles. SVG's own `pathLength` is not drawn on iOS. */
  length: 9.2 + 5.2 + 3.2 + 2 * Math.PI * 4.2,
  width: 4.2,
  dot: { cx: 25, cy: 9.6, r: 2.6 },
} as const;

/** How big it is on the blue pages. The phone's own start screen has it in the same size (app.json). */
export const START_LOGO = 124;

/** How much of the line is drawn, 0 to 1. Nothing to do is not "all done". */
export function shareDone(done: number, all: number): number {
  if (all <= 0) return 0;
  return Math.min(Math.max(done / all, 0), 1);
}
