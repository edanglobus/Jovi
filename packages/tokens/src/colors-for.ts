// The semantic colors of a look and a background, for the phone. The web gets the same from looks.css.
import { looks } from "./looks";
import { tokens } from "./tokens";

type Semantic = typeof tokens.color.semantic;

export type Look = "light" | "dark";
export type Background = "clean" | keyof typeof looks.background;

/** `tokens.color.semantic`, and `bg.top`: the color at the top of a tab page. */
export type Colors = {
  [Group in keyof Semantic]: { [Name in keyof Semantic[Group]]: string };
} & { bg: { top: string } };

export function colorsFor(look: Look, background: Background): Colors {
  const base = look === "dark" ? looks.dark : tokens.color.semantic;
  // Clean has no color of its own at the top.
  const clean = { ...base, bg: { ...base.bg, top: base.bg.page } };
  if (background === "clean") return clean;
  const changed = looks.background[background][look];
  return {
    ...clean,
    bg: { ...clean.bg, ...changed.bg },
    border: { ...clean.border, ...changed.border },
  };
}
