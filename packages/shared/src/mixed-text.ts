// A phone lays out a line by its first letter, so "דיסייף - Dsafe, Nakhal Poleg Street, Israel" comes out with its
// parts in the wrong order. The web always starts from the page's own side.

const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/g;
const LETTER = /\p{L}/u;
/** Takes no room and isn't read aloud: the line starts from the left. */
const FROM_THE_LEFT = "\u200e";

const startsRightToLeft = (text: string) => Boolean(text.match(LETTER)?.[0].match(RIGHT_TO_LEFT));

/**
 * The same mark for a name or an address on one line, in any language: it starts on the left like the lines around it,
 * and its words keep their order. Not for a note: whole sentences in Hebrew read from the right.
 */
export const lineMark = (text: string): string => (startsRightToLeft(text) ? FROM_THE_LEFT : "");

/** The mark to put before a text that starts in Hebrew or Arabic but is mostly Latin; else "". */
export function directionMark(text: string): string {
  if (!startsRightToLeft(text)) return "";
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return latin > (text.match(RIGHT_TO_LEFT)?.length ?? 0) ? FROM_THE_LEFT : "";
}
