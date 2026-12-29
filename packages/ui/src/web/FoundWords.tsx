// One thing that was found, with the typed part in blue: a row of FindField and FindBox.
import type { IconName } from "../icons/names";

export type FindItem = {
  id: string;
  title: string;
  line?: string | undefined;
  /** For a row that does something, as "Someone new". */
  icon?: IconName;
};

type Part = { start: number; end: number };

/** Digits typed with or without their dashes: "2025550" is in "202-555-0142". */
function digitsIn(text: string, typed: string): Part | null {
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
function partOf(text: string, typed: string): Part | null {
  const low = text.toLowerCase();
  const wanted = typed.trim().toLowerCase();
  if (wanted === "" || low.length !== text.length) return null;
  const word = ` ${low}`.indexOf(` ${wanted}`);
  const start = word === -1 ? low.indexOf(wanted) : word;
  return start === -1 ? digitsIn(text, wanted) : { start, end: start + wanted.length };
}

function Marked({ text, part }: { text: string; part: Part | null }) {
  if (!part) return text;
  return (
    <>
      {text.slice(0, part.start)}
      <span className="text-text-link">{text.slice(part.start, part.end)}</span>
      {text.slice(part.end)}
    </>
  );
}

/** What was found: the typed part is blue in the name, else in the number or the street under it. */
export function FoundWords({ item, typed }: { item: FindItem; typed: string }) {
  const { title, line, icon } = item;
  const inTitle = icon ? null : partOf(title, typed);
  const inLine = icon || inTitle || !line ? null : partOf(line, typed);
  return (
    <span className="min-w-0 wrap-anywhere">
      <span className="block text-label text-text-primary">
        <Marked text={title} part={inTitle} />
      </span>{" "}
      {line ? (
        <span className="block text-body-small text-text-secondary">
          <Marked text={line} part={inLine} />
        </span>
      ) : null}
    </span>
  );
}
