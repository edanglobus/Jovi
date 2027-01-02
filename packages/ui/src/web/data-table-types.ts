// The props of the web DataTable (B343, B372), shared by the table and the cards. Props: AGENTS.md.
import type { StepColor } from "@jovi/shared";
import type { ReactNode } from "react";
import type { OutlineShape } from "./OutlineRows";

export type DataTableColumn<Row extends object> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** `end` for money and counts (right in left-to-right). */
  align?: "start" | "end";
  /** Width in px. Fixed widths keep columns still when text changes, and cut long text to fit. */
  width?: number;
  /** How narrow long text lets the column get before the table scrolls; `width` when left out. */
  minWidth?: number;
  /** With a row open `beside` the table, the column shows only in a table this wide: `medium` 560 px,
   * `wide` 860 px. Left out: always. The row action needs `wide`. */
  besideNeeds?: "medium" | "wide";
  /** The cell's shape in an outline row (`outline`): two lines when left out. */
  outline?: OutlineShape;
  /** The head is a button that orders the list by this column. `by`: which end comes first now; null when
   * the list goes by another column. */
  sort?: { by: "down" | "up" | null; onSort: () => void } | undefined;
};

export type DataTableSelection<Row extends object> = {
  /** Names the header box that picks every row on the page. */
  selectAllLabel: string;
  /** Names a row's box ("Select job #1042"). */
  rowLabel: (row: Row) => string;
  /** Picked row ids; leave out to let the table keep them. */
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
};

export type DataTableGroup<Row extends object> = {
  id: string;
  title: string;
  /** The title in a step's color (design/v4/servlex-look). */
  titleStep?: StepColor | undefined;
  /** At the end of the band, as "3 jobs · $565.00". */
  total?: string;
  /** Beside the title, as "6 jobs since Fri, Dec 18". */
  note?: string | undefined;
  /** At the end of the band, for the whole group. A group with one shows with no rows too. */
  action?: DataTableAction | undefined;
  /** Under the group's rows: a `TextLink` to the rest of them. */
  more?: ReactNode;
  rows: Row[];
};

export type DataTableLoadMore = { label: string; onLoad: () => void; loading?: boolean };

export type DataTableTotals = {
  items: { label: string; value: string; tone?: "success" | "warning" }[];
  /** The one line shown instead under 900 px. */
  short: string;
};

export type DataTableRowOpen<Row extends object> = {
  /** Names the row's open button ("Open job for Kevin Brooks"). */
  label: (row: Row) => string;
  onOpen: (row: Row) => void;
  /** False: this row only shows, with no open button. Left out: every row opens. */
  canOpen?: ((row: Row) => boolean) | undefined;
  /** The row that is open beside the list. */
  openId?: string | undefined;
  /** It opens in a looking Drawer (`modal={false}`), so columns make room (`besideNeeds`). */
  beside?: boolean | undefined;
};

export type DataTableAction = {
  label: string;
  /** Read aloud, with the row in it ("Assign tech to Kevin Brooks"). */
  name: string;
  /** Light blue, as a button in a row of the new look. */
  isSoft?: boolean;
} & (
  | {
      onSelect: () => void;
      /** Being sent: the button stays but does nothing. */
      busy?: boolean;
      href?: never;
    }
  /** A real link: a page or a `tel:`. */
  | { href: string; onSelect?: never; busy?: never }
);

export type DataTableRowAction<Row extends object> = {
  /** Names the button column for screen readers. */
  columnLabel: string;
  /** Soft blue, and seen on the row under the mouse or with the focus; always where nothing hovers. */
  isOnHover?: boolean | undefined;
  forRow: (row: Row) => DataTableAction | null;
};

/** A row under 900 px: `start` and `end` on top, `note` and `status` below. */
export type DataTableCard = {
  start: ReactNode;
  end?: ReactNode;
  note?: ReactNode;
  status?: ReactNode;
};

export type DataTablePicture = { picture: ReactNode; words: string };

type CommonProps<Row extends object> = {
  /** Names the table for screen readers. */
  label: string;
  columns: DataTableColumn<Row>[];
  rowId: (row: Row) => string;
  selection?: DataTableSelection<Row>;
  /** The strip above the column labels. */
  totals?: DataTableTotals;
  /** A click on a row opens it; each row also gets a button for the keyboard. */
  rowOpen?: DataTableRowOpen<Row>;
  rowAction?: DataTableRowAction<Row>;
  /** The row under 900 px. Without it (or with `selection`) the table stays and scrolls sideways. */
  card?: (row: Row) => DataTableCard;
  /** Above the table, inside the card (title, count, menu). */
  header?: ReactNode;
  /** The one row when there are none, under the column heads; "load older" and the note stay under
   * it. An `EmptyRow` when there never was any, an `EmptyState` when nothing matches. */
  empty?: ReactNode;
  /** The row after the last one: what goes there next, while the list only starts (an `EmptyRow`). */
  next?: ReactNode;
  /** With `empty` or `next`: outline rows under it, for a list that starts. Not for "no match". */
  outline?: boolean;
  /** With `empty`: a picture with its words, at the end of the card. */
  emptyPicture?: DataTablePicture;
  className?: string;
};

type PageProps = {
  /** Rows per page (10). With `pageCount`, the size of the API's pages. */
  pageSize?: number;
  /** Pages from the API: `rows` is that page, `page` counts from 1. */
  page?: number;
  pageCount?: number;
  onPageChange?: (page: number) => void;
  /** Footer text, as "Page 1 of 19". */
  pageLabel: (page: number, count: number) => string;
  previousLabel: string;
  nextLabel: string;
};

type OlderProps = {
  /** "Show older jobs". Leave it out when there is no more. */
  loadMore?: DataTableLoadMore;
  /** Footer text, as "8 of 8 jobs from the last 7 days". */
  footerNote?: string;
};

type None<Props> = { [Key in keyof Props]?: never };

type RowsProps<Row extends object> = {
  /** Keep the same array between renders (`useMemo`): a new one rebuilds every row. */
  rows: Row[];
  groups?: never;
};

type GroupsProps<Row extends object> = {
  /** Rows under bands, in this order. Keep the same array between renders, as `rows`. */
  groups: DataTableGroup<Row>[];
  rows?: never;
};

/** Rows in pages, or every row (flat or in groups) with "load older": never a mix. */
export type DataTableProps<Row extends object> = CommonProps<Row> &
  (
    | (RowsProps<Row> & PageProps & None<OlderProps>)
    | ((RowsProps<Row> | GroupsProps<Row>) & OlderProps & None<PageProps>)
  );

/** A group ready to draw, with the state of each row. No `title` for a plain list. */
export type DataTableSection<Row extends object> = Partial<
  Pick<DataTableGroup<Row>, "titleStep" | "total" | "note" | "action" | "more">
> & {
  id: string;
  title?: string;
  rows: { id: string; row: Row; picked: boolean; toggle: (on: boolean) => void }[];
};
