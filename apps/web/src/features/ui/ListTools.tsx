// The tools over a list in the new look: its pills, then the search and its Filters button.
import type { ReactNode } from "react";
import "./list-tools.css";

export function ListTools({
  pills,
  search,
  filters,
}: {
  pills: ReactNode;
  search: ReactNode;
  filters: ReactNode;
}) {
  return (
    <div className="list-tools">
      {pills}
      <div className="list-tools-find">
        <div>{search}</div>
        {filters}
      </div>
    </div>
  );
}
