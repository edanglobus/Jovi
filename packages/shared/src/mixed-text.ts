// A phone lays out a line by its first letter, so "דיסייף - Dsafe, Nakhal Poleg Street, Israel" comes out with its
// parts in the wrong order. The web always starts from the page's own side.

const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/g;
const LETTER = /\p{L}/u;
/** Takes no room and isn't read aloud: the line starts from the left. */
const FROM_THE_LEFT = "\u200e";

/** The mark to put before a text that starts in Hebrew or Arabic but is mostly Latin; else "". */
export function directionMark(text: string): string {
  const first = text.match(LETTER)?.[0];
  if (!first?.match(RIGHT_TO_LEFT)) return "";
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return latin > (text.match(RIGHT_TO_LEFT)?.length ?? 0) ? FROM_THE_LEFT : "";
}
