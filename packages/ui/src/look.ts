// The look and the background the phone shows now (B674). `showLook` is called by the app's appearance
// feature only; everything else asks for colors and never which look is on.
import {
  type Background,
  type Colors,
  colorsFor,
  type LegacyColors,
  type Look,
  legacyColorsFor,
  tokens,
} from "@jovi/tokens";
import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import { Uniwind } from "uniwind";

/** What is dark in both looks: a toast, the page behind a photo, a business's letter. */
type Stage = { back: string; line: string; words: string; success: string };

/** `legacy`: the v3 colors of the screens B355 still has to move. */
export type ThemeColors = Colors & { legacy: LegacyColors; stage: Stage };

/** Dims the page under a dialog, at 40%. */
export const SHADE = tokens.color.semantic.text.primary;

const DARK = colorsFor("dark", "clean");
/** Behind a big photo in the new look: black and white in both looks. */
export const PHOTO_STAGE = { back: DARK.bg.page, words: DARK.text.primary };

/** `device`: as the phone is set. */
export type LookToShow = { look: Look | "device"; background: Background };
type Shown = { look: Look; background: Background };

const ON_DARK = DARK.status;
const made = new Map<string, ThemeColors>();

function themeColors({ look, background }: Shown): ThemeColors {
  const key = `${look} ${background}`;
  const kept = made.get(key);
  if (kept) return kept;
  const base = colorsFor(look, background);
  const legacy = legacyColorsFor(look, background);
  const { text, bg, border, status } = base;
  const stage =
    look === "dark"
      ? { back: bg.selected, line: border.strong, words: text.primary, success: status.success }
      : { back: SHADE, line: SHADE, words: text.onAction, success: ON_DARK.success };
  const colors = { ...base, legacy, stage };
  made.set(key, colors);
  return colors;
}

let asked: LookToShow = { look: "light", background: "clean" };
/** The phone was told. Until then it may be dark by its own setting. */
let isSet = false;
let shown: Shown = { look: "light", background: "clean" };
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const colorsNow = () => themeColors(shown);
const lookNow = () => shown.look;

const kebab = (name: string) =>
  name.replace(/([A-Z]|\d+)/g, (part) => `-${part.toLowerCase()}`).replace(/^-/, "");

/** The colors as the variables of `@jovi/tokens/theme.css`, which the classes read. */
export function cssVariables(colors: Colors): Record<string, string> {
  return Object.fromEntries(
    Object.entries(colors).flatMap(([group, names]) =>
      group === "legacy" || group === "stage"
        ? []
        : Object.entries(names).map(([name, value]) => [
            `--color-${kebab(group)}-${kebab(name)}`,
            value,
          ]),
    ),
  );
}

function apply() {
  const isDark = Appearance.getColorScheme() === "dark";
  const deviceLook = isDark ? "dark" : "light";
  const next: Shown = { ...asked, look: asked.look === "device" ? deviceLook : asked.look };
  if (next.look === shown.look && next.background === shown.background) return;
  shown = next;
  const variables = cssVariables(colorsNow());
  // Both of Uniwind's own themes get them: which one it is on follows the phone, not the choice.
  Uniwind.updateCSSVariables("light", variables);
  Uniwind.updateCSSVariables("dark", variables);
  for (const listener of listeners) listener();
}

/** Turns the whole app to a look and a background at once, the phone's own parts (keyboard, menus) too. */
export function showLook(next: LookToShow): void {
  if (next.look !== asked.look || !isSet) {
    isSet = true;
    Appearance.setColorScheme(next.look === "device" ? "auto" : next.look);
  }
  asked = next;
  apply();
}
Appearance.addChangeListener(apply);

/** The colors on now, by the names of `@jovi/tokens`. */
export const useColors = (): ThemeColors => useSyncExternalStore(subscribe, colorsNow, colorsNow);

/** Only for the phone's own parts that ask for it (status bar, time picker) and for pictures. */
export const useLook = (): Look => useSyncExternalStore(subscribe, lookNow, lookNow);

/** Styles made of colors, as a hook: made once per look and background. */
export function themed<const Styles extends object>(
  make: (colors: ThemeColors) => Styles,
): () => Styles {
  const kept = new Map<ThemeColors, Styles>();
  return () => {
    const colors = useColors();
    const styles = kept.get(colors) ?? make(colors);
    kept.set(colors, styles);
    return styles;
  };
}
