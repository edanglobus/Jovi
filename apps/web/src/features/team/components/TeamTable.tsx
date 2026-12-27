import { DataTable, type DataTableColumn, DataTableText } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { type BalancesView, owesText, type TeamRow } from "../team";

/** The calm words between the name and the amount. */
function Quiet({ children }: { children: ReactNode }) {
  const color = "var(--color-text-secondary)";
  return <span style={{ color, whiteSpace: "nowrap" }}>{children}</span>;
}

const Name = ({ row }: { row: TeamRow }) => (
  <DataTableText top={row.name} {...(row.under !== null && { bottom: row.under })} />
);

const Status = ({ row }: { row: TeamRow }) =>
  row.status !== null && row.offThrough ? (
    <DataTableText top={row.status} bottom={row.offThrough} />
  ) : (
    row.status !== null && <Quiet>{row.status}</Quiet>
  );

function Owes({ balances, row }: { balances: NonNullable<BalancesView>; row: TeamRow }) {
  const words = owesText(balances, row);
  return words && <DataTableText {...words} />;
}

// Widths of the design (387:6611), where all four stand beside an open panel.
const columns = (balances: BalancesView, hasStatus: boolean): DataTableColumn<TeamRow>[] => [
  {
    id: "name",
    header: t("team.column.name"),
    width: 220,
    minWidth: 120,
    outline: "person",
    cell: (row) => <Name row={row} />,
  },
  {
    id: "share",
    header: t("team.column.share"),
    width: 100,
    outline: "line",
    cell: (row) => <Quiet>{row.share}</Quiet>,
  },
  // Only when someone is off or disabled: no empty column.
  ...(hasStatus
    ? [
        {
          id: "status",
          header: t("team.column.status"),
          width: 90,
          outline: "line" as const,
          cell: (row: TeamRow) => <Status row={row} />,
        },
      ]
    : []),
  ...(balances
    ? [
        {
          id: "owes",
          header: t("team.column.balance"),
          align: "end" as const,
          width: 120,
          outline: "line" as const,
          cell: (row: TeamRow) => <Owes balances={balances} row={row} />,
        },
      ]
    : []),
];

/**
 * The members (design/v4/side-panel/web-team-member.png); under 900 px they are cards. A tech's
 * row opens the tech (B245); rows of those who manage only show.
 */
export function TeamTable({
  rows,
  note,
  next,
  balances,
  openId,
  onOpen,
}: {
  rows: TeamRow[];
  /** How many techs; none while `next` says it all. */
  note?: string | undefined;
  /** The row after the owner's, before the first tech. */
  next?: ReactNode;
  balances: BalancesView;
  openId: string | undefined;
  onOpen: (userId: string) => void;
}) {
  const retry = balances?.state === "failed" ? balances.onRetry : null;
  return (
    <DataTable
      label={t("team.title")}
      columns={columns(
        balances,
        rows.some(({ status }) => status !== null),
      )}
      rows={rows}
      rowId={(row) => row.key}
      rowOpen={{
        label: (row) => t("team.open", { name: row.name }),
        onOpen: (row) => onOpen(row.key),
        canOpen: (row) => row.opens,
        openId,
        beside: true,
      }}
      card={(row) => ({
        start: <Name row={row} />,
        end: balances && <Owes balances={balances} row={row} />,
        note: row.share,
        status: <Status row={row} />,
      })}
      next={next}
      outline={next !== undefined}
      footerNote={retry ? t("team.balancesFailed") : note}
      {...(retry && { loadMore: { label: t("ui.error.retry"), onLoad: retry } })}
    />
  );
}
