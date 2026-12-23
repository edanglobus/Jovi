// Monthly technician payroll (design 07, B235, v4 B440): one row per tech under the API's total,
// with its own Export payroll. Shares come from the percent split (Edan, issue 220), never hours x
// rate.
import {
  Button,
  ChartCard,
  ChartCardHead,
  DataTable,
  type DataTableCard,
  type DataTableColumn,
  DataTableText,
} from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { text } from "../../ui";
import type { ExportBanner } from "../insights";
import { type TechPayNumbersRow, type TechPayRow, techPaySubtitle } from "../tech-pay";
import { ExportResult } from "./ExportResult";

const number = (
  id: "jobs" | "revenue" | "parts" | "share",
  header: string,
  width: number,
): DataTableColumn<TechPayRow> => ({
  id,
  header,
  align: "end",
  width,
  cell: (row) => <DataTableText top={row[id]} />,
});

const columns: DataTableColumn<TechPayRow>[] = [
  {
    id: "name",
    header: t("insights.techPayTech"),
    width: 260,
    minWidth: 132,
    cell: (row) => <DataTableText top={row.name} />,
  },
  number("jobs", t("insights.techPayJobs"), 64),
  number("revenue", t("insights.techPayRevenue"), 128),
  number("parts", t("insights.techPayParts"), 128),
  number("share", t("insights.techPayShare"), 128),
];

const cardOf = ({ name, jobs, revenue, parts, share }: TechPayRow): DataTableCard => ({
  start: <DataTableText top={name} />,
  end: <DataTableText top={t("insights.techPayCardShare", { share })} />,
  note: t("insights.techPayCard", { jobs, revenue, parts }),
});

function PayTable({
  rows,
  total,
  header,
}: {
  rows: TechPayRow[];
  total: TechPayNumbersRow;
  header: ReactNode;
}) {
  const { jobs, revenue, parts, share } = total;
  return (
    <DataTable
      label={t("insights.techPay")}
      columns={columns}
      rows={rows}
      rowId={(row) => row.id}
      header={header}
      totals={{
        items: [
          { label: t("insights.techPayJobs"), value: jobs },
          { label: t("insights.techPayRevenue"), value: revenue },
          { label: t("insights.techPayParts"), value: parts },
          { label: t("insights.techPayShare"), value: share },
        ],
        short: t("insights.techPayTotal", { jobs, revenue, parts, share }),
      }}
      card={cardOf}
    />
  );
}

/** The card's one line: failed (with Try again) or no tech pay. */
function Line({ words, onRetry }: { words: string; onRetry?: () => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
      <p style={{ ...text("subhead"), margin: 0, flex: 1, color: "var(--color-ink-muted)" }}>
        {words}
      </p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          {t("ui.error.retry")}
        </Button>
      ) : null}
    </div>
  );
}

function RowsLoading() {
  return (
    <div style={{ display: "grid", gap: "var(--space-sm)" }}>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          data-skeleton="row"
          style={{
            blockSize: 40,
            borderRadius: "var(--radius-sm)",
            background: "var(--color-soft)",
          }}
        />
      ))}
    </div>
  );
}

/** The card without hooks. */
export function TechPayCard({
  month,
  view,
  rows,
  total,
  showExport,
  canExport,
  exporting,
  banner,
  onRetry,
  onExport,
  onRetryExport,
}: {
  month: string;
  view: "loading" | "error" | "ready";
  rows: TechPayRow[];
  /** As answered, never added up here; null until then. */
  total: TechPayNumbersRow | null;
  /** `export.run` in the business; else no button. */
  showExport: boolean;
  canExport: boolean;
  exporting: boolean;
  banner: ExportBanner | null;
  onRetry: () => void;
  onExport: () => void;
  onRetryExport: () => void;
}) {
  const head = {
    title: t("insights.techPay"),
    line: techPaySubtitle(month),
    action: showExport ? (
      <Button variant="secondary" icon="download" disabled={!canExport} onClick={onExport}>
        {exporting ? t("insights.exporting") : t("insights.techPayExport")}
      </Button>
    ) : null,
  };
  return (
    <div>
      <ExportResult banner={banner} onRetry={onRetryExport} />
      {view === "ready" && total && rows.length > 0 ? (
        <PayTable rows={rows} total={total} header={<ChartCardHead {...head} />} />
      ) : (
        <ChartCard {...head}>
          {view === "error" ? (
            <Line words={t("insights.techPayError")} onRetry={onRetry} />
          ) : view === "loading" || !total ? (
            <RowsLoading />
          ) : (
            <Line words={t("insights.techPayEmpty")} />
          )}
        </ChartCard>
      )}
    </div>
  );
}
