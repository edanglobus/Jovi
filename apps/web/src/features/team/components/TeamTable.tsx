import { DataTable, type DataTableColumn, DataTableText, DayLine, StepWord } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import type { TeamToday } from "../hooks/use-techs-now";
import { type BalancesView, owesText, type TeamRow } from "../team";

/** The calm words between the name and the amount. */
function Quiet({ children }: { children: ReactNode }) {
  const color = "var(--color-text-secondary)";
  return <span style={{ color, whiteSpace: "nowrap" }}>{children}</span>;
}

const Name = ({ row, hasPicture = false }: { row: TeamRow; hasPicture?: boolean }) => (
  <DataTableText
    top={row.name}
    {...(row.under !== null && { bottom: row.under })}
    {...(hasPicture && { avatar: row.name })}
  />
);

function Status({ row: { status, offThrough } }: { row: TeamRow }) {
  if (status === null) return null;
  return offThrough ? <DataTableText top={status} bottom={offThrough} /> : <Quiet>{status}</Quiet>;
}

function Owes({ balances, row }: { balances: NonNullable<BalancesView>; row: TeamRow }) {
  const words = owesText(balances, row);
  return words && <DataTableText {...words} />;
}

/** "At Lucy Hale's" in the color of its step; who is off or disabled says that. */
function Now({ row }: { row: TeamRow }) {
  const { now } = row;
  if (now === null) return <Status row={row} />;
  const { words, color, under } = now;
  const isLate = color === "late";
  if (under !== undefined) {
    return <DataTableText top={words} bottom={under} {...(isLate && { tone: "error" as const })} />;
  }
  return color ? <StepWord color={color}>{words}</StepWord> : <Quiet>{words}</Quiet>;
}

type Column = DataTableColumn<TeamRow>;

const nameColumn: Column = {
  id: "name",
  header: t("team.column.name"),
  width: 220,
  minWidth: 120,
  outline: "person",
  cell: (row) => <Name row={row} />,
};

const shareColumn: Column = {
  id: "share",
  header: t("team.column.share"),
  width: 100,
  outline: "line",
  cell: (row) => <Quiet>{row.share}</Quiet>,
};

const statusColumn: Column = {
  id: "status",
  header: t("team.column.status"),
  width: 110,
  outline: "line",
  cell: (row) => <Status row={row} />,
};

const balanceColumns = (balances: BalancesView): Column[] =>
  balances
    ? [
        {
          id: "owes",
          header: t("team.column.balance"),
          align: "end",
          width: 120,
          outline: "line",
          cell: (row) => <Owes balances={balances} row={row} />,
        },
      ]
    : [];

// Widths of the design (387:6611), where all four stand beside an open panel. Status only when someone is off
// or disabled: no empty column.
const columns = (balances: BalancesView, hasStatus: boolean): Column[] => [
  nameColumn,
  shareColumn,
  ...(hasStatus ? [statusColumn] : []),
  ...balanceColumns(balances),
];

/** The new look (B958, design/v4/servlex-look picture 14): where each one is, and their day as on Today. */
const liveColumns = (balances: BalancesView, { pieces, nowAt }: TeamToday): Column[] => [
  { ...nameColumn, cell: (row) => <Name row={row} hasPicture /> },
  {
    id: "now",
    header: t("team.column.now"),
    width: 180,
    minWidth: 120,
    outline: "line",
    cell: (row) => <Now row={row} />,
  },
  {
    id: "day",
    header: t("team.column.day"),
    width: 260,
    besideNeeds: "wide",
    outline: "line",
    cell: (row) => <DayLine bars={jobsOf(pieces, row)} now={nowAt} />,
  },
  {
    id: "jobs",
    header: t("team.column.jobsToday"),
    align: "end",
    width: 90,
    besideNeeds: "wide",
    outline: "line",
    // Not read is not 0.
    cell: (row) => (pieces ? jobsOf(pieces, row).length : null),
  },
  { ...shareColumn, align: "end", besideNeeds: "medium" },
  ...balanceColumns(balances),
];

const jobsOf = (pieces: TeamToday["pieces"], row: TeamRow) =>
  pieces?.filter(({ techId }) => techId === row.key) ?? [];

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
  today = null,
}: {
  rows: TeamRow[];
  /** How many techs; none while `next` says it all. */
  note?: string | undefined;
  /** The row after the owner's, before the first tech. */
  next?: ReactNode;
  balances: BalancesView;
  openId: string | undefined;
  onOpen: (userId: string) => void;
  /** The rows say where everyone is now (B915), with their day; null: they don't. */
  today?: TeamToday | null;
}) {
  const retry = balances?.state === "failed" ? balances.onRetry : null;
  return (
    <DataTable
      label={t("team.title")}
      columns={
        today
          ? liveColumns(balances, today)
          : columns(
              balances,
              rows.some(({ status }) => status !== null),
            )
      }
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
        // In the new look where they are stands under the name.
        start: today ? (
          <DataTableText avatar={row.name} top={row.name} bottom={<Now row={row} />} />
        ) : (
          <Name row={row} />
        ),
        end: balances && <Owes balances={balances} row={row} />,
        ...(!today && { note: row.share, status: <Status row={row} /> }),
      })}
      next={next}
      outline={next !== undefined}
      footerNote={retry ? t("team.balancesFailed") : note}
      {...(retry && { loadMore: { label: t("ui.error.retry"), onLoad: retry } })}
    />
  );
}
