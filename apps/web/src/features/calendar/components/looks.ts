// Token colors for the legend's five looks, the same map as the phone's looks.ts. Tokens only.
import type { StatusLook } from "../calendar";

export const looks: Record<
  StatusLook,
  { fill: string; edge: string; ink: string; dashed?: boolean }
> = {
  scheduled: { fill: "var(--color-soft)", edge: "var(--color-ink-muted)", ink: "var(--color-ink)" },
  on_the_way: {
    fill: "var(--color-accent-soft)",
    edge: "var(--color-accent)",
    ink: "var(--color-ink)",
  },
  in_progress: {
    fill: "var(--color-accent)",
    edge: "var(--color-accent)",
    ink: "var(--color-surface)",
  },
  closed: {
    fill: "var(--color-success-soft)",
    edge: "var(--color-success)",
    ink: "var(--color-ink)",
  },
  offered: {
    fill: "var(--color-warning-soft)",
    edge: "var(--color-warning)",
    ink: "var(--color-ink)",
    dashed: true,
  },
};

/** Legend order in the design. */
export const legend: StatusLook[] = ["scheduled", "on_the_way", "in_progress", "closed", "offered"];

/** Height of one hour on the grid and of the column heads, in px (design). */
export const HOUR_HEIGHT = 52;
export const HEAD_HEIGHT = 48;
export const RAIL_WIDTH = 64;
export const COLUMN_MIN_WIDTH = 180;
/** A Week day column's least width (seven fit a laptop screen, as the design). */
export const WEEK_COLUMN_MIN_WIDTH = 120;
/** The error card's least height, so the toolbar does not jump (design Day / Error). */
export const ERROR_MIN_HEIGHT = 480;
/** The Day / Week switch: inset of the pressed button and each button's least width (design). */
export const SWITCH_INSET = 2;
export const SWITCH_MIN_WIDTH = 96;
