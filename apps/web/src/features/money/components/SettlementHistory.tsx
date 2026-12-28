import type { Balance } from "@jovi/shared";
import {
  DataTable,
  type DataTableCard,
  type DataTableColumn,
  DataTableText,
  EmptyRow,
  GroupCard,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import type { HistoryView } from "../hooks/use-money";
import { type HistoryRow, historyRows } from "../money";
import { TechName } from "./TechName";

const columns: DataTableColumn<HistoryRow>[] = [
  {
    id: "tech",
    header: t("money.column.tech"),
    width: 314,
    minWidth: 132,
    cell: (row) => <TechName name={row.name} />,
  },
  {
    id: "closed",
    header: t("money.column.closed"),
    width: 160,
    minWidth: 104,
    cell: (row) => <DataTableText top={row.date} bottom={row.lines} />,
  },
  {
    id: "amount",
    header: t("money.column.amount"),
    align: "end",
    width: 180,
    minWidth: 128,
    cell: (row) => <DataTableText top={row.amount} />,
  },
];

const cardOf = (row: HistoryRow): DataTableCard => ({
  start: <TechName name={row.name} />,
  end: <DataTableText top={row.amount} />,
  note: row.closed,
});

/** The newest settle-ups across techs; a row opens it read only. */
export function SettlementHistory({
  history,
  balances,
  timeZone,
  selectedId,
  onSelect,
}: {
  history: HistoryView;
  balances: Balance[];
  timeZone: string;
  selectedId: string | null;
  onSelect: (settlementId: string) => void;
}) {
  const title = t("money.history.title");
  const rows = historyRows(history.settlements, balances, timeZone);
  const failed =
    history.state === "error" ? (
      <Banner
        type="warning"
        title={t("money.history.error")}
        body={t("money.history.errorBody")}
        action={{ label: t("ui.error.retry"), onPress: history.onRetry }}
      />
    ) : null;
  if (rows.length === 0) {
    if (failed) {
      return (
        <GroupCard title={title}>
          <li style={{ padding: "var(--space-lg) var(--space-lg) 0" }}>{failed}</li>
        </GroupCard>
      );
    }
    return (
      <GroupCard
        title={title}
        {...(history.state === "loading" && { note: t("money.history.loading") })}
        empty={
          history.state === "loading" ? null : (
            <EmptyRow
              icon="clock"
              title={t("money.history.empty")}
              body={t("money.history.emptyBody")}
            />
          )
        }
      />
    );
  }
  return (
    <div>
      {failed}
      <DataTable
        label={title}
        columns={columns}
        groups={[{ id: "history", title, rows }]}
        rowId={(row) => row.id}
        rowOpen={{
          label: (row) => t("money.history.open", { name: row.name, date: row.date }),
          onOpen: (row) => onSelect(row.id),
          openId: selectedId ?? undefined,
        }}
        card={cardOf}
      />
    </div>
  );
}
