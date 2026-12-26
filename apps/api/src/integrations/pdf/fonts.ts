// The fonts of the PDF, byte copies of @expo-google-fonts (all OFL, see fonts/LICENSE_FONT*):
// Inter 0.4.3 as in the phone app, Noto Sans for the scripts Inter lacks: Hebrew 0.4.1, Arabic
// 0.4.3, SC and KR 0.4.4. tsup copies the folder next to the bundled server.js.
import { accessSync, readFileSync } from "node:fs";
import PDFDocument from "pdfkit";

/** The part of a parsed (fontkit) font used here. */
interface ParsedFont {
  hasGlyphForCodePoint(code: number): boolean;
  ascent: number;
  unitsPerEm: number;
}

export interface Face {
  /** What `pdf.font` takes. */
  source: PDFKit.Mixins.PDFFontSource;
  has(letter: string): boolean;
  /** Bold with no bold file: the letters get an outline. */
  outlined: boolean;
  /** From the baseline to the top of a line, for size 1. */
  ascent: number;
  /** fontkit turns every run of this font around, also numbers. */
  turnsRuns: boolean;
}

interface Family {
  regular: Face;
  bold: Face;
}

interface Script {
  letters: RegExp;
  regular: string;
  /** Chinese and Korean have none: 17 MB more, and an outline reads as bold. */
  bold?: string;
  turnsRuns: boolean;
}

/** First match wins. */
const scripts: Script[] = [
  {
    letters: /\p{scx=Hebrew}/u,
    regular: "NotoSansHebrew_400Regular.ttf",
    bold: "NotoSansHebrew_700Bold.ttf",
    turnsRuns: true,
  },
  {
    letters: /\p{scx=Arabic}/u,
    regular: "NotoSansArabic_400Regular.ttf",
    bold: "NotoSansArabic_700Bold.ttf",
    turnsRuns: true,
  },
  { letters: /\p{sc=Hangul}/u, regular: "NotoSansKR_400Regular.ttf", turnsRuns: false },
  {
    // Also CJK punctuation and full width letters.
    letters: /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\u3000-\u303f\uff00-\uffef]/u,
    regular: "NotoSansSC_400Regular.ttf",
    turnsRuns: false,
  },
];

const pathOf = (name: string) => new URL(`./fonts/${name}`, import.meta.url);

/** pdfkit has no public way to ask a font for a letter. */
function parse(file: Buffer): ParsedFont {
  // A first font of our own: with none given pdfkit loads Helvetica from a file we don't ship.
  const font = file as unknown as string;
  const pdf = new PDFDocument({ autoFirstPage: false, font });
  return (pdf as unknown as { _font: { font: ParsedFont } })._font.font;
}

const factsOf = (font: ParsedFont) => ({
  has: (letter: string) => font.hasGlyphForCodePoint(letter.codePointAt(0) as number),
  ascent: font.ascent / font.unitsPerEm,
});

/** Reads and parses the files of one script; pdfkit takes the parsed font, so this runs once. */
function openScript({ regular, bold, turnsRuns }: Script): Family {
  const open = (name: string, outlined: boolean): Face => {
    const font = parse(readFileSync(pathOf(name)));
    const source = font as unknown as PDFKit.Mixins.PDFFontSource;
    return { source, ...factsOf(font), outlined, turnsRuns };
  };
  const face = open(regular, false);
  return { regular: face, bold: bold ? open(bold, false) : { ...face, outlined: true } };
}

export type Fonts = ReturnType<typeof createFonts>;

/** Throws when a file is not there, so a broken image stops at the start, not at an invoice. */
export function createFonts() {
  const openInter = (name: string): Face & { source: Buffer } => {
    const source = readFileSync(pathOf(name));
    return { source, ...factsOf(parse(source)), outlined: false, turnsRuns: false };
  };
  const inter = {
    regular: openInter("Inter_400Regular.ttf"),
    bold: openInter("Inter_700Bold.ttf"),
  };
  for (const { regular, bold } of scripts) {
    for (const name of bold ? [regular, bold] : [regular]) accessSync(pathOf(name));
  }

  // The Noto files are up to 10 MB, so each script is read at its first letter, then kept.
  const opened = new Map<Script, Family>();
  const familyOf = (letter: string) => {
    if (inter.regular.has(letter) && inter.bold.has(letter)) return inter;
    const script = scripts.find(({ letters }) => letters.test(letter));
    if (!script) return null;
    const family = opened.get(script) ?? openScript(script);
    opened.set(script, family);
    return family.regular.has(letter) && family.bold.has(letter) ? family : null;
  };
  return {
    inter,
    isInter: (letter: string) => familyOf(letter) === inter,
    /** The font that has the letter, or null when none has. */
    faceOf: (letter: string, bold: boolean): Face | null =>
      familyOf(letter)?.[bold ? "bold" : "regular"] ?? null,
  };
}
