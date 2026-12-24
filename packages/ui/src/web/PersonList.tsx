// Web PersonList (design v4 insights): people with a short line and what to do for each, inside a
// ChartCard. A person in a GroupCard is a ListRow.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";

export type PersonListRow = {
  id: string;
  /** Also gives the Avatar its initials. */
  name: string;
  /** Under the name, as "4 jobs, last in August". */
  line: string;
  /** At the end: a small secondary ButtonLink. */
  end?: ReactNode;
};

export type PersonListProps = { rows: readonly PersonListRow[] };

export function PersonList({ rows }: PersonListProps) {
  return (
    <ul className="m-0 flex list-none flex-col p-0 font-sans">
      {rows.map((row) => (
        <li
          key={row.id}
          className="m-0 flex items-center gap-3 border-0 border-t border-solid border-border-default py-2"
        >
          {/* The words already say the name. */}
          <span aria-hidden="true" className="flex">
            <Avatar name={row.name} />
          </span>
          <div className="min-w-0 flex-1 wrap-anywhere">
            <p className="m-0 text-body-small font-[500] text-text-primary">{row.name}</p>
            <p className="m-0 text-body-small text-text-tertiary">{row.line}</p>
          </div>
          {row.end ? <div className="flex shrink-0">{row.end}</div> : null}
        </li>
      ))}
    </ul>
  );
}
