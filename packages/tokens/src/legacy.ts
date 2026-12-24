// v3 design tokens (legacy), synced from Figma on 2026-12-12: variables "Jovi v3/Color" (comments
// give the Figma name), "Jovi / Space & Radius" and text styles "Jovi/…". Screens still use them
// through @jovi/shared until the screens move to `tokens`; B355 deletes this file.
// Moved here from @jovi/shared unchanged (B338): no new value goes here, but one Edan asks for.
import { phoneFont } from "./phone-font";
import { tokens } from "./tokens";

export const colors = {
  background: "#F2F2F4", // bg
  surface: "#FFFFFF", // surface
  warm: "#F7F6F3", // warm
  soft: "#EFEEEA", // soft
  separator: "#E3E3E8", // sep
  ink: "#111114", // ink, label
  inkMuted: "#5E5E66", // label2
  inkFaint: "#8A8A93", // label3
  accent: "#2F5BEA", // accent
  accentSoft: "#E7EDFD", // accent-soft
  // Fill and text of the main v3 button: soft blue, Edan 2026-12-22 (v4 brand/100 and brand/800).
  accentFill: "#D1E0FF", // accent-fill
  accentFillInk: "#0040C1", // accent-fill-ink
  success: "#1E8E4E", // ok
  successSoft: "#E5F4EA", // ok-soft
  warning: "#B25E00", // warn
  warningSoft: "#FFF1DF", // warn-soft
  danger: "#C8372D", // red
  dangerSoft: "#FBE9E7", // red-soft
} as const;

// Steps of 4 (Figma space/4 ... space/32).
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, full: 999 } as const;

export type TextStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight?: number;
  fontWeight: "400" | "500" | "600";
  letterSpacing?: number;
  // Digits of one width, so money lines up and does not jump as it changes (B339).
  fontVariant?: readonly "tabular-nums"[];
};

const tabular = ["tabular-nums"] as const;

// Line heights and spacing are from Figma where the style exposes them.
export const textStyles = {
  largeTitle: {
    fontFamily: phoneFont,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "600",
    letterSpacing: -0.8,
  },
  title1: { fontFamily: phoneFont, fontSize: 28, fontWeight: "600" },
  title2: { fontFamily: phoneFont, fontSize: 22, fontWeight: "600" },
  headline: { fontFamily: phoneFont, fontSize: 17, fontWeight: "600" },
  body: { fontFamily: phoneFont, fontSize: 17, fontWeight: "400" },
  callout: {
    fontFamily: phoneFont,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "400",
    letterSpacing: -0.1,
  },
  subhead: { fontFamily: phoneFont, fontSize: 14, lineHeight: 18, fontWeight: "500" },
  footnote: { fontFamily: phoneFont, fontSize: 13, fontWeight: "400" },
  caption: { fontFamily: phoneFont, fontSize: 12, lineHeight: 16, fontWeight: "500" },
  numberXl: { fontFamily: phoneFont, fontSize: 40, fontWeight: "600", fontVariant: tabular },
  numberL: { fontFamily: phoneFont, fontSize: 24, fontWeight: "600", fontVariant: tabular },
} as const satisfies Record<string, TextStyle>;

export const typography = {
  fontFamily: tokens.font.sans, // the web's list, as --font-sans
  minSize: 12,
} as const;
