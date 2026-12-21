// `/insights/history`: Monthly archive (design web reports-and-payroll, states from 07). Read only.
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import {
  AppLink,
  Banner,
  buttonStyle,
  type Column,
  EmptyState,
  ErrorState,
  LoadingState,
  OfflineBanner,
  oneLine,
  PageHeader,
  Pill,
  Table,
  tableCard,
} from "../../ui";
import type { ArchiveRow, ArchiveYear, YearChip } from "../archive";
import { ExportButton } from "../components/ExportButton";
import { ExportResult } from "../components/ExportResult";
import { useArchive } from "../hooks/use-archive";
import type { ExportBanner, InsightsState } from "../insights";

const bold: CSSProperties = { ...oneLine, fontWeight: "var(--text-headline-font-weight)" };

const value = (words: string, style: CSSProperties = oneLine) => (
  <span title={words} style={style}>
    {words}
  </span>
);

const columns = (): Column<ArchiveRow>[] => [
  {
    key: "month",
    header: t("insights.month"),
    cell: (row) => (
      <AppLink
        href={row.href}
        title={row.name}
        style={{ ...oneLine, color: "var(--color-accent)" }}
      >
        {row.name}
      </AppLink>
    ),
  },
  { key: "revenue", header: t("insights.revenue"), cell: (row) => value(row.revenue, bold) },
  { key: "profit", header: t("insights.profit"), cell: (row) => value(row.profit) },
  { key: "jobs", header: t("insights.jobs"), cell: (row) => value(row.jobs) },
  {
    key: "settlement",
    header: t("insights.settlement"),
    cell: (row) =>
      row.settlement === "open" ? (
        <Pill label={t("insights.settlementOpen")} tone="accent" />
      ) : (
        <Pill label={t("insights.settlementClosed")} tone="success" />
      ),
  },
  { key: "average", header: t("insights.avgTicket"), cell: (row) => value(row.average) },
  { key: "vsPrev", header: t("insights.vsPrev"), cell: (row) => value(row.vsPrev) },
];

/** One chip per year, then All time; the pressed one is the URL's year. */
function YearChips({ chips, onYear }: { chips: YearChip[]; onYear: (year: ArchiveYear) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }}>
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          aria-pressed={chip.pressed}
          onClick={() => onYear(chip.year)}
          style={{
            ...buttonStyle("ghost"),
            ...(chip.pressed && {
              background: "var(--color-accent-soft)",
              color: "var(--color-accent)",
            }),
          }}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}

/** The page without hooks (data and state come in). Export to Excel: the pressed year (B211). */
export function ArchivePanel({
  state,
  empty,
  chips,
  rows,
  showExport,
  exporting,
  building,
  canExport,
  banner,
  onYear,
  onExport,
  onRetryExport,
  onRetry,
}: {
  state: InsightsState;
  /** The answer held has no month with a job (`archiveEmpty`): design 07 Empty, no chips or table. */
  empty: boolean;
  chips: YearChip[];
  rows: ArchiveRow[];
  /** `export.run` and `job.view_all` in the business; else no button. */
  showExport: boolean;
  exporting: boolean;
  /** A queued export of this month or year is building (B303). */
  building?: boolean;
  canExport: boolean;
  banner: ExportBanner | null;
  onYear: (year: ArchiveYear) => void;
  onExport: () => void;
  onRetryExport: () => void;
  onRetry: () => void;
}) {
  const header = (
    <PageHeader
      title={t("insights.historyTitle")}
      subtitle={t("insights.historySubtitle")}
      actions={
        state === "no_access" || !showExport ? undefined : (
          <ExportButton
            on={canExport}
            exporting={exporting}
            building={building}
            onPress={onExport}
          />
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
        <ErrorState title={t("insights.error")} onRetry={onRetry} />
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
      {!empty && chips.length > 0 ? <YearChips chips={chips} onYear={onYear} /> : null}
      {!empty && chips.length > 0 ? (
        <div style={{ ...tableCard, overflowX: "auto" }}>
          <Table columns={columns()} rows={rows} />
        </div>
      ) : null}
    </>
  );
}

/** `/insights/history`: every month since the business started (F12). */
export function ArchivePage() {
  return <ArchivePanel {...useArchive()} />;
}
