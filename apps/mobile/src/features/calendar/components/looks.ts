// Token colors for the legend's five looks (design Calendar legend). No hex here: tokens only.
import { colors } from "@jovi/ui";
import type { StatusLook } from "../calendar";

export const looks: Record<
  StatusLook,
  { fill: string; edge: string; ink: string; dashed?: boolean }
> = {
  scheduled: { fill: colors.soft, edge: colors.inkMuted, ink: colors.ink },
  on_the_way: { fill: colors.accentSoft, edge: colors.accent, ink: colors.ink },
  in_progress: { fill: colors.accent, edge: colors.accent, ink: colors.surface },
  closed: { fill: colors.successSoft, edge: colors.success, ink: colors.ink },
  offered: { fill: colors.warningSoft, edge: colors.warning, ink: colors.ink, dashed: true },
};

/** Legend order in the design. */
export const legend: StatusLook[] = ["scheduled", "on_the_way", "in_progress", "closed", "offered"];

/** Height of one hour on the grid, and the hours shown first (8a). */
export const HOUR_HEIGHT = 52;
export const FIRST_HOUR = 8;
export const VISIBLE_HOURS = 12;
