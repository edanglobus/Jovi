import type { Balance, Settlement } from "@jovi/shared";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { type Column, oneLine, Pill, type PillTone, Table, tableCard } from "../../ui";
import { type TechRow, techRows } from "../money";
import { rowName } from "../questions";

type Row = TechRow & { id: string };

const right: CSSProperties = { display: "block", textAlign: "end", whiteSpace: "nowrap" };

const tone = (cents: number): PillTone =>
  cents < 0 ? "warning" : cents > 0 ? "accent" : "success";

const columns: Column<Row>[] = [
  {
    key: "tech",
    header: t("money.column.tech"),
    cell: (row) => (
      <span style={oneLine} title={row.name}>
        {row.name}
      </span>
    ),
  },
  {
    key: "status",
    header: t("money.column.status"),
    cell: (row) => <Pill label={row.status} tone={tone(row.cents)} />,
  },
  {
    key: "balance",
    header: t("money.column.balance"),
    cell: (row) => <span style={right}>{row.balance}</span>,
  },
  {
    key: "lastSettled",
    header: t("money.column.lastSettled"),
    cell: (row) => <span style={{ whiteSpace: "nowrap" }}>{row.lastSettled}</span>,
  },
];

/** One row per tech, $0 techs too; a click or Enter opens the tech drawer, disputed or not. */
export function BalancesTable({
  balances,
  settlements,
  timeZone,
  disputed,
  selectedId,
  onSelect,
}: {
  balances: Balance[];
  settlements: Settlement[];
  timeZone: string;
  /** Techs with an open fix request: their name reads "Naomi (disputed)" (B196). */
  disputed: ReadonlySet<string>;
  selectedId: string | null;
  onSelect: (techId: string) => void;
}) {
  const rows = techRows(balances, settlements, timeZone).map((row) => ({
    ...row,
    id: row.techId,
    name: rowName(row.name, disputed.has(row.techId)),
  }));
  return (
    <section style={{ ...tableCard, marginBlockEnd: "var(--space-xl)" }}>
      <Table
        columns={columns}
        rows={rows}
        selectedId={selectedId ?? undefined}
        onSelect={onSelect}
      />
    </section>
  );
}
