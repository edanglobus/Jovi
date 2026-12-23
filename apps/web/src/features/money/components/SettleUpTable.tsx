import type { Balance, Settlement } from "@jovi/shared";
import {
  Badge,
  type BadgeTone,
  DataTable,
  type DataTableCard,
  type DataTableColumn,
  DataTableText,
  EmptyRow,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { lastSettledDay, type TechRow, techRows } from "../money";
import { rowName } from "../questions";
import { TechName } from "./TechName";

type Row = TechRow & {
  /** "Naomi (disputed)" with an open fix request (B196). */
  shownName: string;
  /** The card's line; none when never settled. */
  settledLine: string | null;
};

const tone = (cents: number): BadgeTone => (cents < 0 ? "warning" : cents > 0 ? "info" : "neutral");

const Status = ({ row }: { row: Row }) => <Badge tone={tone(row.cents)}>{row.status}</Badge>;

const columns: DataTableColumn<Row>[] = [
  {
    id: "tech",
    header: t("money.column.tech"),
    width: 314,
    minWidth: 132,
    outline: "person",
    cell: (row) => <TechName name={row.name} shown={row.shownName} />,
  },
  {
    id: "status",
    header: t("money.column.status"),
    width: 112,
    outline: "line",
    cell: (row) => <Status row={row} />,
  },
  {
    id: "lastSettled",
    header: t("money.column.lastSettled"),
    width: 128,
    besideNeeds: "medium",
    outline: "line",
    cell: (row) => <DataTableText top={row.lastSettled} muted />,
  },
  {
    id: "balance",
    header: t("money.column.balance"),
    align: "end",
    width: 120,
    outline: "line",
    cell: (row) => <DataTableText top={row.balance} />,
  },
];

const cardOf = (row: Row): DataTableCard => ({
  start: <TechName name={row.name} shown={row.shownName} />,
  end: <DataTableText top={row.balance} />,
  note: row.settledLine,
  status: <Status row={row} />,
});

/** One row per tech, $0 techs too: a click opens the tech, Settle up opens the confirm step. */
export function SettleUpTable({
  balances,
  settlements,
  timeZone,
  disputed,
  selectedId,
  isPanelOpen,
  canSettle,
  canSend,
  onSelect,
  onSettleUp,
}: {
  balances: Balance[];
  settlements: Settlement[];
  timeZone: string;
  disputed: ReadonlySet<string>;
  selectedId: string | null;
  /** Any panel beside the page, also one of no row here: the columns that don't fit go. */
  isPanelOpen: boolean;
  /** Without it no row has the button. */
  canSettle: boolean;
  /** False while offline or stale: the button stays but does nothing. */
  canSend: boolean;
  onSelect: (techId: string) => void;
  onSettleUp: (techId: string) => void;
}) {
  const rows = techRows(balances, settlements, timeZone).map((row): Row => {
    const date = lastSettledDay(settlements, row.techId, timeZone);
    return {
      ...row,
      shownName: rowName(row.name, disputed.has(row.techId)),
      settledLine: date === null ? null : t("money.lastSettled", { date }),
    };
  });
  return (
    <DataTable
      label={t("money.settleUp")}
      columns={columns}
      groups={[{ id: "settle-up", title: t("money.settleUp"), rows }]}
      rowId={(row) => row.techId}
      rowOpen={{
        label: (row) => t("money.openTech", { name: row.shownName }),
        onOpen: (row) => onSelect(row.techId),
        openId: selectedId ?? (isPanelOpen ? "no-row" : undefined),
        beside: true,
      }}
      rowAction={{
        columnLabel: t("money.settleUp"),
        forRow: (row) =>
          canSettle && row.cents !== 0
            ? {
                label: t("money.settleUp"),
                name: t("money.settleUpWith", { name: row.name }),
                busy: !canSend,
                onSelect: () => onSettleUp(row.techId),
              }
            : null,
      }}
      card={cardOf}
      outline
      empty={<EmptyRow icon="wallet" title={t("money.empty")} body={t("money.emptyBody")} />}
    />
  );
}
