// The web DataTable under 900 px (design/v4/jobs-table-small-screen.png): one white card per group.
import { cn } from "./cn";
import { ActionButton, BandText, OPENS, OpenButton, opening, openOnClick } from "./DataTableParts";
import type {
  DataTableCard,
  DataTableRowAction,
  DataTableRowOpen,
  DataTableSection,
} from "./data-table-types";
import { FLAT, FLAT_PAGE, ROW_HOVER } from "./layer";

export type DataTableCardsProps<Row extends object> = {
  /** Names the list when there are no groups. */
  label: string;
  sections: DataTableSection<Row>[];
  card: (row: Row) => DataTableCard;
  rowOpen?: DataTableRowOpen<Row> | undefined;
  rowAction?: DataTableRowAction<Row> | undefined;
};

const CARD =
  "m-0 box-border shrink-0 overflow-clip rounded-card border border-border-default bg-bg-card";
/** In the new look the title stands on the page and only the rows are in the gray group. */
const GROUP = cn(FLAT, "flat:overflow-clip flat:rounded-sheet flat:border-0");
const TITLED = cn(CARD, FLAT_PAGE, "flat:rounded-none flat:border-0");

export function DataTableCards<Row extends object>({
  label,
  sections,
  card,
  rowOpen,
  rowAction,
}: DataTableCardsProps<Row>) {
  return sections.map((section) => {
    // A plain list with no rows would be an empty box.
    if (section.rows.length === 0 && !section.action) return null;
    const list =
      section.rows.length === 0 ? null : (
        <ul
          aria-label={section.title === undefined ? label : undefined}
          className={cn("m-0 list-none p-0 font-sans", GROUP)}
        >
          {section.rows.map(({ id, row }) => (
            <CardRow
              key={id}
              row={row}
              content={card(row)}
              isOpen={rowOpen?.openId === id}
              rowOpen={opening(rowOpen, row)}
              rowAction={rowAction}
            />
          ))}
        </ul>
      );
    if (section.title === undefined) {
      return (
        <div key={section.id} className={TITLED}>
          {list}
        </div>
      );
    }
    return (
      <section key={section.id} aria-label={section.title} className={TITLED}>
        <div className="box-border flex min-h-12 flex-col justify-center border-b border-border-default bg-bg-selected px-3.5 py-2 font-sans last:border-b-0 flat:min-h-9 flat:border-b-0 flat:bg-transparent flat:px-0">
          <BandText section={section} />
        </div>
        {list}
        {section.more ? (
          <div className="flex h-12 items-center justify-center border-t border-border-default font-sans flat:border-t-0">
            {section.more}
          </div>
        ) : null}
      </section>
    );
  });
}

function CardRow<Row extends object>({
  row,
  content,
  isOpen,
  rowOpen,
  rowAction,
}: {
  row: Row;
  content: DataTableCard;
  isOpen: boolean;
  rowOpen?: DataTableRowOpen<Row> | undefined;
  rowAction?: DataTableRowAction<Row> | undefined;
}) {
  const { start, end, note, status } = content;
  // Nothing hovers on a card: what it opens has the same button.
  const action = rowAction?.isOnHover ? null : rowAction?.forRow(row);
  const hasNote = note !== undefined && note !== null;
  const hasStatus = status !== undefined && status !== null;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the row's open button is the keyboard way in
    <li
      onClick={openOnClick(rowOpen, row)}
      className={cn(
        "relative flex flex-col gap-1.5 border-b border-border-default px-3.5 py-3 last:border-b-0",
        "text-body-small text-text-primary",
        isOpen ? "bg-bg-brand-subtle hover:bg-bg-brand-subtle" : ROW_HOVER,
        rowOpen && OPENS,
      )}
    >
      {rowOpen ? <OpenButton rowOpen={rowOpen} row={row} isOpen={isOpen} /> : null}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">{start}</div>
        {end ? <div className="shrink-0 text-end">{end}</div> : null}
      </div>
      {hasNote || hasStatus || action ? (
        // Wraps: on a very narrow card the button goes under the words instead of over them.
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <div
            className={cn(
              "flex min-w-0 text-text-secondary",
              action ? "flex-col" : "flex-wrap items-center gap-x-2",
            )}
          >
            {/* One size for a plain string and a DataTableText (late, in red); never cut. */}
            {hasNote ? (
              <div className="text-[13px] font-[500] leading-5 **:whitespace-normal **:text-[13px] **:leading-5">
                {note}
              </div>
            ) : null}
            {status}
          </div>
          {action ? (
            <div className="ms-auto">
              <ActionButton action={action} />
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
