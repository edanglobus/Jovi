import { DataTable, type DataTableColumn, DataTableText, StepWord } from "@jovi/ui/web";
import { type ReactNode, useMemo } from "react";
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

function Status({ row: { status, offThrough, step } }: { row: TeamRow }) {
  if (step !== null) return <StepWord color={step.color}>{step.words}</StepWord>;
  if (status === null) return null;
  return offThrough ? <DataTableText top={status} bottom={offThrough} /> : <Quiet>{status}</Quiet>;
}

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
  // Only when someone is at work, off or disabled: no empty column.
  ...(hasStatus
    ? [
        {
          id: "status",
          header: t("team.column.status"),
          width: 110,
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
  isLive = false,
}: {
  rows: TeamRow[];
  /** How many techs; none while `next` says it all. */
  note?: string | undefined;
  /** The row after the owner's, before the first tech. */
  next?: ReactNode;
  balances: BalancesView;
  openId: string | undefined;
  onOpen: (userId: string) => void;
  /** The rows say where everyone is now (B915). */
  isLive?: boolean;
}) {
  const retry = balances?.state === "failed" ? balances.onRetry : null;
  const list = useMemo(
    () =>
      isLive
        ? { groups: [{ id: "now", title: t("team.now"), titleStep: "done" as const, rows }] }
        : { rows },
    [isLive, rows],
  );
  return (
    <DataTable
      label={t("team.title")}
      columns={columns(
        balances,
        rows.some(({ status, step }) => status !== null || step !== null),
      )}
      {...list}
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
