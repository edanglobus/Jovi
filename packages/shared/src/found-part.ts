// Where the typed text is in what was found, so that part can be blue: the web's FoundWords and the phone's ListRow.

export type FoundPart = { start: number; end: number };

/** Digits typed with or without their dashes: "2025550" is in "202-555-0142". */
function digitsIn(text: string, typed: string): FoundPart | null {
  if (!/^[\d\s().+-]+$/.test(typed)) return null;
  const wanted = typed.replace(/\D/g, "");
  const places = [...text.matchAll(/\d/g)].map(({ index }) => index);
  const at = places
    .map((place) => text[place])
    .join("")
    .indexOf(wanted);
  const start = places[at];
  const last = places[at + wanted.length - 1];
  return wanted === "" || start === undefined || last === undefined
    ? null
    : { start, end: last + 1 };
}

/** The typed text where a word starts with it, else where it is: "Holly Green" for "gr". */
export function foundPart(text: string, typed: string): FoundPart | null {
  const low = text.toLowerCase();
  const wanted = typed.trim().toLowerCase();
  if (wanted === "" || low.length !== text.length) return null;
  const word = ` ${low}`.indexOf(` ${wanted}`);
  const start = word === -1 ? low.indexOf(wanted) : word;
  return start === -1 ? digitsIn(text, wanted) : { start, end: start + wanted.length };
}
