// The web's own font file (B339), for devices that are not Apple's (B365): in public/fonts,
// declared in fonts.css; fonts.test.ts pins both to these names.

/** The file name in @fontsource-variable/inter (variable weights, Latin subset). */
export const INTER_FILE = "inter-latin-wght-normal.woff2";

/** Where the web serves it (public/fonts). */
export const INTER_URL = `/fonts/${INTER_FILE}`;
