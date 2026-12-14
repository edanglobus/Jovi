import { z } from "zod";

// Languages the app ships. V0 is US English; Hebrew (Israel) comes later as one more entry.

export const appLocales = ["en-US"] as const;
export type AppLocale = (typeof appLocales)[number];
export const appLocaleSchema = z.enum(appLocales);

export const DEFAULT_LOCALE: AppLocale = "en-US";

export type TextDirection = "ltr" | "rtl";

const rightToLeft = new Set(["ar", "fa", "he", "ur", "yi"]);

/** Which way text runs for a locale, so the layout can flip (RTL-ready). */
export function textDirection(locale: string): TextDirection {
  return rightToLeft.has(new Intl.Locale(locale).language) ? "rtl" : "ltr";
}
