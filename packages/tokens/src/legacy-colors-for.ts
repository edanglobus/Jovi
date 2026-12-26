// The v3 colors of a look and a background, for the phone's screens that still use them. B355 deletes it.
import { type Background, colorsFor, type Look } from "./colors-for";
import { colors } from "./legacy";

export type LegacyColors = { [Name in keyof typeof colors]: string };

export function legacyColorsFor(look: Look, background: Background): LegacyColors {
  if (look === "light" && background === "clean") return colors;
  const { text, bg, border, status } = colorsFor(look, background);
  const page = {
    background: bg.page,
    warm: bg.hover,
    soft: bg.selected,
    separator: border.default,
  };
  if (look === "light") return { ...colors, ...page };
  return {
    ...page,
    surface: bg.surface,
    ink: text.primary,
    inkMuted: text.tertiary,
    inkFaint: text.quaternary,
    accent: text.link,
    accentSoft: bg.brandSelected,
    accentFill: bg.brandSelected,
    accentFillInk: text.link,
    success: status.success,
    successSoft: status.successBg,
    warning: status.warning,
    warningSoft: status.warningBg,
    danger: status.danger,
    dangerSoft: status.dangerBg,
  };
}
