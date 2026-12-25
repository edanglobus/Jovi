// Lays out text with letters Inter lacks: right to left order, a font for each script, and lines
// cut to a width. pdfkit does none of these. Spec: agent-os/specs/2026-12-25-1945-invoice-any-script
import bidiFactory from "bidi-js";
import { LineBreaker } from "linebreak";
import type PDFDocument from "pdfkit";
import type { Face, Fonts } from "./fonts";

type Pdf = InstanceType<typeof PDFDocument>;

/** Letters of one font and one direction, in reading order. */
interface Run {
  text: string;
  /** Unicode bidi level: odd is right to left. */
  level: number;
  face: Face;
}

/** What pdfkit draws in one go, in seen order. */
interface Piece {
  text: string;
  face: Face;
  width: number;
  /** Drawn from the right by fontkit. */
  turned: boolean;
}

export interface Line {
  pieces: Piece[];
  width: number;
}

export interface LineStyle {
  size: number;
  bold: boolean;
  width: number;
}

/** Direction marks, joiners, variation selectors: they steer the layout and print nothing. */
const INVISIBLE = /\p{Default_Ignorable_Code_Point}/u;
export const isInvisible = (letter: string) => INVISIBLE.test(letter);

const JOINER = "\u200d";
/** Zero width space and non-joiner: Arabic letters on their two sides do not join. */
const SPLITTER = /[\u200b\u200c]/;
/** Goes with the letter before it. */
const FOLLOWS = /[\s\p{M}\u200d]/u;
const RIGHT_TO_LEFT = /[\p{sc=Hebrew}\p{sc=Arabic}]/u;

const bidi = bidiFactory();
const segmenter = new Intl.Segmenter();
/** Whole letters, each with its marks. */
const lettersOf = (text: string) => Array.from(segmenter.segment(text), ({ segment }) => segment);

/** The font for the next letter of a line, or null when it prints nothing. */
function faceFor(letter: string, open: Run | undefined, bold: boolean, fonts: Fonts) {
  const follows = open && FOLLOWS.test(letter) && open.face.has(letter);
  // Only a joiner after an Arabic letter has work left: it gives that letter its joined form.
  if (isInvisible(letter) && !(letter === JOINER && follows)) return null;
  return follows ? open.face : fonts.faceOf(letter, bold);
}

function runsOf(text: string, levels: Uint8Array, bold: boolean, fonts: Fonts): Run[] {
  const runs: Run[] = [];
  let open: Run | undefined;
  let at = 0;
  for (const letter of text) {
    const level = levels[at] ?? 0;
    at += letter.length;
    if (SPLITTER.test(letter) || open?.level !== level) open = undefined;
    const face = faceFor(letter, open, bold, fonts);
    if (!face) continue;
    if (open?.face === face) {
      open.text += letter;
    } else {
      open = { text: letter, level, face };
      runs.push(open);
    }
  }
  return runs;
}

/** Rule L2 of Unicode bidi: from the highest level down, turn each stretch around. */
function inSeenOrder(runs: Run[]): Run[] {
  const seen = [...runs];
  for (let level = Math.max(0, ...runs.map((run) => run.level)); level > 0; level--) {
    let from = 0;
    while (from < seen.length) {
      let to = from;
      while ((seen[to]?.level ?? 0) >= level) to++;
      seen.splice(from, to - from, ...seen.slice(from, to).reverse());
      from = to + 1;
    }
  }
  return seen;
}

/** An empty list makes pdfkit lay out the whole text, not word by word from the left. */
const layoutOf = (turned: boolean) => (turned ? { features: [] as [] } : {});

/** fontkit turns a run around by its letters, not by its level: these are the cases it gets wrong. */
function textsOf({ text, level, face }: Run): Pick<Piece, "text" | "turned">[] {
  if (level % 2 === 0) {
    const parts = face.turnsRuns ? lettersOf(text) : [text];
    return parts.map((part) => ({ text: part, turned: false }));
  }
  const mirrored = Array.from(text, (letter) => bidi.getMirroredCharacter(letter) ?? letter).join(
    "",
  );
  if (RIGHT_TO_LEFT.test(text)) return [{ text: mirrored, turned: true }];
  return [{ text: lettersOf(mirrored).reverse().join(""), turned: false }];
}

export function createAnyScript(pdf: Pdf, fonts: Fonts) {
  function layLine(text: string, levels: Uint8Array, { size, bold }: LineStyle): Line {
    const pieces = inSeenOrder(runsOf(text.trimEnd(), levels, bold, fonts)).flatMap((run) =>
      textsOf(run).map(({ text: part, turned }): Piece => {
        const { face } = run;
        const width = pdf.font(face.source, size).widthOfString(part, layoutOf(turned));
        return { text: part, face, width, turned };
      }),
    );
    return { pieces, width: pieces.reduce((sum, piece) => sum + piece.width, 0) };
  }

  /** Lines of a text with no line break in it, one at a time. */
  function* wrap(text: string, style: LineStyle): Generator<Line> {
    const { levels } = bidi.getEmbeddingLevels(text);
    const lay = (from: number, to: number) =>
      layLine(text.slice(from, to), levels.subarray(from), style);
    const breaks = Array.from(new LineBreaker(text), ({ position }) => position);

    const inter = fonts.inter[style.bold ? "bold" : "regular"];
    const space = pdf.font(inter.source, style.size).widthOfString(" ");

    /** How many of the breaks from `next` on fit, by the sum of their words. */
    const guess = (from: number, next: number) => {
      let [start, sum, count] = [from, 0, 0];
      for (const end of breaks.slice(next)) {
        const word = lay(start, end).width;
        if (sum + word > style.width) break;
        const spaces = end - start - text.slice(start, end).trimEnd().length;
        sum += word + spaces * space;
        start = end;
        count += 1;
      }
      return count;
    };
    /** The end of the most letters of a too long word that fit; at least one. */
    const cut = (from: number, to: number) => {
      const letters = lettersOf(text.slice(from, to));
      const endOf = (count: number) => from + letters.slice(0, count).join("").length;
      // Measured as drawn: joined letters are not as wide as the same letters alone.
      const isFull = (count: number) => lay(from, endOf(count)).width > style.width;
      let [fits, over] = [1, 2];
      // Doubling first: a word can be 1,000 letters long, and a line holds about 100.
      while (over < letters.length && !isFull(over)) [fits, over] = [over, over * 2];
      over = Math.min(over, letters.length);
      while (over - fits > 1) {
        const middle = Math.floor((fits + over) / 2);
        if (isFull(middle)) over = middle;
        else fits = middle;
      }
      return endOf(fits);
    };

    if (text.length === 0) yield { pieces: [], width: 0 };
    let [from, next] = [0, 0];
    while (from < text.length) {
      let count = guess(from, next);
      // The sum can be a little off, so the line itself decides.
      while (count > 0 && lay(from, breaks[next + count - 1] as number).width > style.width)
        count--;
      const to =
        count > 0 ? (breaks[next + count - 1] as number) : cut(from, breaks[next] as number);
      yield lay(from, to);
      from = to;
      next += count;
    }
  }

  return {
    /** One line at a time, so a caller can let other work run between two lines. */
    *linesOf(text: string, style: LineStyle): Generator<Line> {
      for (const part of text.split("\n")) yield* wrap(part, style);
    },

    /** Draws one line from its left end; `baseline` is where the letters stand. */
    draw({ pieces }: Line, x: number, baseline: number, size: number, color: string) {
      let left = x;
      for (const { text, face, width, turned } of pieces) {
        pdf.font(face.source, size).fillColor(color);
        if (face.outlined) pdf.strokeColor(color).lineWidth(size * 0.03);
        pdf.text(text, left, baseline, {
          lineBreak: false,
          baseline: "alphabetic",
          fill: true,
          stroke: face.outlined,
          ...layoutOf(turned),
        });
        left += width;
      }
    },
  };
}
