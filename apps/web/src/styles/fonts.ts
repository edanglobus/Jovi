// The web's font (B339). Inter is self-hosted: the file in public/fonts, preloaded by
// index.html and declared in fonts.css; fonts.test.ts pins all three to these names.

/** The file name in @fontsource-variable/inter (variable weights, Latin subset). */
export const INTER_FILE = "inter-latin-wght-normal.woff2";

/** Where the web serves it (public/fonts). */
export const INTER_URL = `/fonts/${INTER_FILE}`;

/** Shown until Inter loads (font-display: swap) and for characters outside its subset. */
export const FONT_FALLBACK = "ui-sans-serif, system-ui, sans-serif";

/** A CSS font-family value: the family first, then the system fallback. */
export const fontStack = (family: string) => `"${family}", ${FONT_FALLBACK}`;
