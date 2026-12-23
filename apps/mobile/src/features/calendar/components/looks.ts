// Token colors for the legend's five looks (design Calendar legend). No hex here: tokens only.

import type { StatusWord } from "@jovi/shared";
import { colors } from "@jovi/ui";

export const looks: Record<
  StatusWord,
  { fill: string; edge: string; ink: string; dashed?: boolean }
> = {
  accepted: { fill: colors.soft, edge: colors.inkMuted, ink: colors.ink },
  on_the_way: { fill: colors.accentSoft, edge: colors.accent, ink: colors.ink },
  arrived: { fill: colors.accent, edge: colors.accent, ink: colors.surface },
  done: { fill: colors.successSoft, edge: colors.success, ink: colors.ink },
  needs_tech: { fill: colors.warningSoft, edge: colors.warning, ink: colors.ink, dashed: true },
  // The calendar leaves canceled jobs out; here so every word has a look.
  canceled: { fill: colors.soft, edge: colors.inkMuted, ink: colors.ink },
};

/** Legend order: as a job moves. No Canceled: the calendar leaves it out. */
export const legend: StatusWord[] = ["needs_tech", "accepted", "on_the_way", "arrived", "done"];

/** Height of one hour on the grid, and the hours shown first (8a). */
export const HOUR_HEIGHT = 52;
export const FIRST_HOUR = 8;
export const VISIBLE_HOURS = 12;
