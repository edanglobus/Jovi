// `/insights/history`: Monthly archive (design web reports-and-payroll, states from 07). Read only.
import {
  Badge,
  DataTable,
  type DataTableCard,
  type DataTableColumn,
  DataTableText,
  Segmented,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { ImportLink } from "../../imports";
import {
  Banner,
  Breadcrumb,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  PageHeader,
  text,
} from "../../ui";
import { type ArchiveRow, type ArchiveYear, importedMonths, type YearChip } from "../archive";
import { ExportButton } from "../components/ExportButton";
import { ExportResult } from "../components/ExportResult";
import { InsightsCrumb } from "../components/InsightsCrumb";
import { useArchive } from "../hooks/use-archive";
import type { ExportBanner, InsightsState } from "../insights";

const number = (
  id: "revenue" | "profit" | "jobs" | "average" | "vsPrev",
  header: string,
  width: number,
): DataTableColumn<ArchiveRow> => ({
  id,
  header,
  align: "end",
  width,
  cell: (row) => <DataTableText top={row[id]} />,
});

/** Its name, and what is not as usual about it. */
const Month = ({ row }: { row: ArchiveRow }) => (
  <span
    style={{
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: "var(--space-sm)",
    }}
  >
    <DataTableText top={row.name} />
    {row.settlement === "open" ? (
      <Badge tone="info" hollow>
        {t("insights.settlementOpen")}
      </Badge>
    ) : null}
    {row.isImported ? <DataTableText top={t("insights.imported")} muted /> : null}
  </span>
);

const columns: DataTableColumn<ArchiveRow>[] = [
  {
    id: "month",
    header: t("insights.month"),
    width: 200,
    minWidth: 124,
    cell: (row) => <Month row={row} />,
  },
  number("revenue", t("insights.revenue"), 112),
  number("profit", t("insights.businessProfit"), 112),
  number("jobs", t("insights.jobs"), 64),
  number("average", t("insights.avgTicket"), 96),
  number("vsPrev", t("insights.vsPrev"), 96),
];

const cardLine = ({ profit, jobsLine, average, vsPrev }: ArchiveRow) => {
  const line = t("insights.historyCard", { profit, jobs: jobsLine, average });
  return /\d/.test(vsPrev) ? t("insights.historyCardVs", { line, vsPrev }) : line;
};

const cardOf = (row: ArchiveRow): DataTableCard => ({
  start: <Month row={row} />,
  end: <DataTableText top={t("insights.historyCardRevenue", { revenue: row.revenue })} />,
  note: cardLine(row),
});

/** One year each, then All time; the picked one is the URL's year. */
function YearPick({ chips, onYear }: { chips: YearChip[]; onYear: (year: ArchiveYear) => void }) {
  const picked = chips.find((chip) => chip.pressed);
  return (
    <div>
      <Segmented
        label={t("insights.year")}
        options={chips.map((chip) => ({ value: String(chip.year), label: chip.label }))}
        value={picked ? String(picked.year) : null}
        onValueChange={(value) => {
          const chip = chips.find((one) => String(one.year) === value);
          if (chip) onYear(chip.year);
        }}
      />
    </div>
  );
}

/** The page without hooks (data and state come in). Export to Excel: the pressed year (B211). */
export function ArchivePanel({
  state,
  isFromMoney,
  empty,
  chips,
  rows,
  importHref = null,
  showExport,
  exporting,
  building,
  canExport,
  banner,
  onYear,
  onOpenMonth,
  onExport,
  onRetryExport,
  onRetry,
}: {
  state: InsightsState;
  /** Opened from Money: the page belongs there, not under Insights. */
  isFromMoney: boolean;
  /** The answer held has no month with a job (`archiveEmpty`): design 07 Empty, no years or table. */
  empty: boolean;
  chips: YearChip[];
  rows: ArchiveRow[];
  /** The import of past jobs; null without `import.run`. */
  importHref?: string | null;
  /** `export.run` and `job.view_all` in the business; else no button. */
  showExport: boolean;
  exporting: boolean;
  /** A queued export of this month or year is building (B303). */
  building?: boolean;
  canExport: boolean;
  banner: ExportBanner | null;
  onYear: (year: ArchiveYear) => void;
  onOpenMonth: (href: string) => void;
  onExport: () => void;
  onRetryExport: () => void;
  onRetry: () => void;
}) {
  const here = t("insights.historyTitle");
  const { rows: months, note: importedNote } = importedMonths(rows);
  const exportButton = showExport ? (
    <ExportButton on={canExport} exporting={exporting} building={building} onPress={onExport} />
  ) : null;
  const header = (
    <PageHeader
      eyebrow={
        isFromMoney ? (
          <Breadcrumb above={[{ label: t("money.title"), href: "/money" }]} here={here} />
        ) : (
          <InsightsCrumb here={here} />
        )
      }
      title={here}
      subtitle={t("insights.historySubtitle")}
      actions={
        state === "no_access" ? undefined : (
          <>
            {importHref === null ? null : <ImportLink href={importHref} />}
            {exportButton}
          </>
        )
      }
    />
  );
  if (state === "no_access") {
    return (
      <>
        {header}
        <EmptyState icon="user" title={t("insights.noAccess")} body={t("insights.noAccessBody")} />
      </>
    );
  }
  if (state === "error") {
    return (
      <>
        {header}
        <ErrorState isPage title={t("insights.error")} onRetry={onRetry} />
      </>
    );
  }
  if (state === "loading") {
    return (
      <>
        {header}
        <LoadingState label={t("insights.loading")} />
      </>
    );
  }
  return (
    <>
      {header}
      <ExportResult banner={banner} onRetry={onRetryExport} />
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("insights.stale")}
          body={t("insights.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: onRetry }}
        />
      ) : null}
      {empty ? (
        <EmptyState
          icon="chart"
          title={t("insights.empty")}
          body={t("insights.historyEmptyBody")}
        />
      ) : null}
      {!empty && chips.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
          <YearPick chips={chips} onYear={onYear} />
          <DataTable
            label={t("insights.historyTitle")}
            columns={columns}
            rows={months}
            rowId={(row) => row.id}
            rowOpen={{
              label: (row) => t("insights.openMonth", { month: row.name }),
              onOpen: (row) => onOpenMonth(row.href),
            }}
            card={cardOf}
          />
          {importedNote ? (
            <p
              className="on-page is-bare"
              style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}
            >
              {importedNote}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** `/insights/history`: every month since the business started (F12). */
export function ArchivePage() {
  return <ArchivePanel {...useArchive()} />;
}
