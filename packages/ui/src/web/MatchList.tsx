// Web MatchList (design/v4/new-job-any-order/web.png): what fits the typed text, right under its fields. A press
// takes one of them.
import { cn } from "./cn";
import { DrawerNote } from "./DrawerNote";

export type MatchListProps = {
  /** Names the list for screen readers, e.g. "Customers". */
  label: string;
  items: readonly { id: string; title: string; line?: string | undefined }[];
  onPick: (id: string) => void;
  /** Under them, e.g. "2 more. Keep typing to find them." */
  more?: string | undefined;
};

export function MatchList({ label, items, onPick, more }: MatchListProps) {
  return (
    <div className="flex flex-col gap-1.5 font-sans">
      <ul
        aria-label={label}
        className="m-0 list-none overflow-clip rounded-control border border-solid border-border-default p-0"
      >
        {items.map(({ id, title, line }) => (
          <li
            key={id}
            className="m-0 border-0 border-solid border-border-default not-first:border-t"
          >
            <button
              type="button"
              onClick={() => onPick(id)}
              className={cn(
                "m-0 box-border flex min-h-11 w-full cursor-pointer flex-wrap items-baseline justify-between gap-x-4 border-0 bg-transparent px-3.5 py-2.5 text-start font-sans text-body-small",
                "outline-none hover:bg-bg-hover focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-focus-ring",
              )}
            >
              <span className="min-w-0 font-[500] text-text-primary wrap-anywhere">{title}</span>{" "}
              {line ? <span className="text-text-tertiary">{line}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      {more ? <DrawerNote>{more}</DrawerNote> : null}
    </div>
  );
}
