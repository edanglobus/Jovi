import { businessClock, type JobsTablePage, type JobsTableRow } from "@jovi/shared";
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  type DataTableCard,
  type DataTableColumn,
  type DataTableLoadMore,
  DataTableText,
  EmptyState,
} from "@jovi/ui/web";
import { useMemo, useState } from "react";
import { t } from "../../../i18n";
import { oneLine, useNow } from "../../ui";
import type { DateFilter } from "../jobs";
import {
  amountText,
  bandsOf,
  customerText,
  heldText,
  openLabel,
  type RowActs,
  rowButton,
  statusText,
  techText,
  totalsStrip,
  whenText,
} from "../table";

function Tech({ job }: { job: JobsTableRow }) {
  const tech = techText(job);
  if ("none" in tech) return <DataTableText top={tech.none} muted />;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
      <Avatar name={tech.name} size="sm" />
      <span style={{ ...oneLine, minInlineSize: 0, color: "var(--color-text-secondary)" }}>
        {tech.name}
      </span>
    </div>
  );
}

function Status({ job }: { job: JobsTableRow }) {
  const { words, ...dot } = statusText(job);
  return <Badge {...dot}>{words}</Badge>;
}

// Widths of the design (327:2679), so the columns stay put when the words change. When is wider:
// "Wed, Dec 16, 6 days late" is never cut.
export const jobColumns = (timeZone: string, now: Date): DataTableColumn<JobsTableRow>[] => [
  {
    id: "customer",
    header: t("jobs.column.customer"),
    width: 314,
    minWidth: 200,
    cell: (job) => <DataTableText {...customerText(job)} />,
  },
  {
    id: "when",
    header: t("jobs.column.when"),
    width: 160,
    besideNeeds: "medium",
    cell: (job) => <DataTableText {...whenText(job, timeZone, now).cell} />,
  },
  {
    id: "tech",
    header: t("jobs.column.tech"),
    width: 164,
    minWidth: 132,
    besideNeeds: "wide",
    outline: "person",
    cell: (job) => <Tech job={job} />,
  },
  {
    id: "status",
    header: t("jobs.column.status"),
    width: 120,
    outline: "line",
    cell: (job) => <Status job={job} />,
  },
  {
    id: "amount",
    header: t("jobs.column.amount"),
    align: "end",
    width: 92,
    besideNeeds: "medium",
    cell: (job) => <DataTableText {...amountText(job)} />,
  },
];

/** The row under 900 px. No tech, as in the design: the drawer has it. */
function cardOf(job: JobsTableRow, timeZone: string, now: Date): DataTableCard {
  const when = whenText(job, timeZone, now);
  return {
    start: <DataTableText {...customerText(job)} />,
    end: <DataTableText {...amountText(job)} />,
    note: when.late ? <DataTableText top={when.short} tone="error" /> : when.short,
    status: <Status job={job} />,
  };
}

/** The jobs in bands (design v4 jobs-table): a click opens one, under 900 px they are cards. */
export function JobsTable({
  page,
  timeZone,
  date,
  selectedId,
  rowActs,
  onSelect,
  older,
  onlyUnpaid,
  onClearFilters,
}: {
  page: JobsTablePage;
  timeZone: string;
  /** The date filter these rows were asked with, for the words of the note. */
  date: DateFilter | null;
  selectedId: string | null;
  rowActs: RowActs;
  onSelect: (id: string) => void;
  /** Show older jobs; null when there are none. */
  older: Omit<DataTableLoadMore, "label"> | null;
  /** The Unpaid view alone: when it is empty, nobody owes anything. */
  onlyUnpaid: boolean;
  /** Null when there is nothing to clear. */
  onClearFilters: (() => void) | null;
}) {
  // Ticks each minute: the words move on with no new ask.
  const now = useNow();
  const today = businessClock(now, timeZone).day;
  const isNarrowed = onClearFilters !== null;
  const [isDoneOpen, setDoneOpen] = useState(false);
  const groups = useMemo(
    () =>
      bandsOf(
        page,
        today,
        // Narrowed to find something: what is found shows.
        isNarrowed ? null : { isOpen: isDoneOpen, onToggle: () => setDoneOpen(!isDoneOpen) },
      ),
    [page, today, isDoneOpen, isNarrowed],
  );
  return (
    <DataTable
      label={t("jobs.title")}
      columns={jobColumns(timeZone, now)}
      groups={groups}
      rowId={(job) => job.id}
      totals={totalsStrip(page)}
      rowOpen={{
        label: openLabel,
        onOpen: (job) => onSelect(job.id),
        openId: selectedId ?? undefined,
        beside: true,
      }}
      rowAction={{
        columnLabel: t("jobs.column.button"),
        forRow: (job) => rowButton(job, rowActs),
      }}
      card={(job) => cardOf(job, timeZone, now)}
      empty={
        <EmptyState
          title={t(onlyUnpaid ? "jobs.emptyUnpaid" : "jobs.empty")}
          body={t(onlyUnpaid ? "jobs.emptyUnpaidBody" : "jobs.emptyBody")}
        >
          {onClearFilters ? (
            <Button variant="secondary" onClick={onClearFilters}>
              {t("jobs.clearFilters")}
            </Button>
          ) : null}
        </EmptyState>
      }
      {...(page.items.length > 0 && { footerNote: heldText(page, date) })}
      {...(older && { loadMore: { ...older, label: t("jobs.older") } })}
    />
  );
}
