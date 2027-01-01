// Money's Look back in the new look (B959, picture 49): the months themselves, not two links to them. A press opens
// that month.
import {
  DataTable,
  type DataTableColumn,
  DataTableText,
  EmptyState,
  ProgressBar,
} from "@jovi/ui/web";
import { useNavigate } from "@tanstack/react-router";
import { t } from "../../../i18n";
import { objects } from "../../brand";
import { text } from "../../ui";
import { useMonthsBack } from "../hooks/use-months-back";
import type { MonthBack } from "../months-back";
import { InsightStates } from "./InsightStates";

const Name = ({ row }: { row: MonthBack }) => (
  <span style={{ display: "flex", alignItems: "baseline", gap: "var(--space-xs)" }}>
    <DataTableText top={row.name} />
    {row.note ? <DataTableText top={row.note} muted /> : null}
  </span>
);

const number = (
  id: "jobs" | "revenue" | "profit",
  header: string,
  width: number,
): DataTableColumn<MonthBack> => ({
  id,
  header,
  align: "end",
  width,
  cell: (row) => <DataTableText top={row[id]} />,
});

const columnsOf = (year: string): DataTableColumn<MonthBack>[] => [
  { id: "month", header: year, width: 160, cell: (row) => <Name row={row} /> },
  number("jobs", t("insights.jobs"), 64),
  {
    id: "bar",
    header: "",
    minWidth: 120,
    // The number beside it says the same.
    cell: (row) => (
      <div aria-hidden="true" style={{ flex: 1 }}>
        <ProgressBar label="" value={row.size} max={1} />
      </div>
    ),
  },
  number("revenue", t("insights.charged"), 120),
  number("profit", t("insights.youKept"), 120),
];

export function MonthsBack() {
  const { state, isEmpty, years, onRetry } = useMonthsBack();
  const navigate = useNavigate();
  const isShown = years !== null && !isEmpty;
  return (
    <InsightStates state={state} onRetry={onRetry}>
      {years === null ? null : isShown ? (
        <>
          {years.map(({ year, months }) => (
            <DataTable
              key={year}
              label={t("insights.monthsOf", { year })}
              columns={columnsOf(year)}
              rows={months}
              rowId={(row) => row.id}
              rowOpen={{
                label: (row) => t("insights.openMonth", { month: row.name }),
                onOpen: ({ href }) => void navigate({ href }),
              }}
              card={(row) => ({
                start: <Name row={row} />,
                end: <DataTableText top={row.profit} />,
                note: t("insights.monthCard", { jobs: row.jobsLine, charged: row.revenue }),
              })}
            />
          ))}
          <p
            className="on-page is-bare"
            style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}
          >
            {t("insights.monthsHint")}
          </p>
        </>
      ) : (
        <EmptyState
          title={t("insights.empty")}
          body={t("insights.historyEmptyBody")}
          object={objects.insights}
        />
      )}
    </InsightStates>
  );
}
