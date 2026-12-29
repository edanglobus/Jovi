// One thing that was found, with the typed part in blue: a row of FindField and FindBox.
import { type FoundPart, foundPart } from "@jovi/shared";
import type { IconName } from "../icons/names";

export type FindItem = {
  id: string;
  title: string;
  line?: string | undefined;
  /** For a row that does something, as "Someone new". */
  icon?: IconName;
};

function Marked({ text, part }: { text: string; part: FoundPart | null }) {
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
  const inTitle = icon ? null : foundPart(title, typed);
  const inLine = icon || inTitle || !line ? null : foundPart(line, typed);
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
