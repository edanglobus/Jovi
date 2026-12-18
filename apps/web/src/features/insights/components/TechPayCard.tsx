// Monthly technician payroll (design 07, B235): one row per tech, then Total, with its own Export
// payroll. Shares come from the percent split (Edan, issue 220), never hours x rate.
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, type Column, cardStyle, Icon, Table, text } from "../../ui";
import type { ExportBanner } from "../insights";
import { type TechPayRow, techPaySubtitle } from "../tech-pay";
import { oneLine } from "./BreakdownCard";
import { ExportResult } from "./ExportResult";

// Long names and amounts stay on one line, cut with "…" (07 Long content).
const cut: CSSProperties = { ...oneLine, display: "block", maxInlineSize: 240 };

const cell = (value: (row: TechPayRow) => string) => (row: TechPayRow) => (
  <span style={{ ...cut, fontWeight: row.total ? 600 : undefined }}>{value(row)}</span>
);

const columns = (): Column<TechPayRow>[] => [
  { key: "name", header: t("insights.techPayTech"), cell: cell((row) => row.name) },
  { key: "jobs", header: t("insights.techPayJobs"), cell: cell((row) => row.jobs) },
  { key: "revenue", header: t("insights.techPayRevenue"), cell: cell((row) => row.revenue) },
  { key: "parts", header: t("insights.techPayParts"), cell: cell((row) => row.parts) },
  { key: "share", header: t("insights.techPayShare"), cell: cell((row) => row.share) },
];

const muted: CSSProperties = { ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" };

function Body({
  view,
  rows,
  onRetry,
}: {
  view: "loading" | "error" | "ready";
  rows: TechPayRow[];
  onRetry: () => void;
}) {
  if (view === "loading") {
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
  if (view === "error") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-md)" }}>
        <p style={{ ...muted, flex: 1 }}>{t("insights.techPayError")}</p>
        <Button variant="ghost" onPress={onRetry}>
          {t("ui.error.retry")}
        </Button>
      </div>
    );
  }
  // Only the Total row: no tech had a done job in the month.
  if (rows.length <= 1) return <p style={muted}>{t("insights.techPayEmpty")}</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <Table columns={columns()} rows={rows} />
    </div>
  );
}

/** The card without hooks. `rows` already hold the Total row last. */
export function TechPayCard({
  month,
  view,
  rows,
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
  /** `export.run` in the business; else no button. */
  showExport: boolean;
  canExport: boolean;
  exporting: boolean;
  banner: ExportBanner | null;
  onRetry: () => void;
  onExport: () => void;
  onRetryExport: () => void;
}) {
  return (
    <section aria-label={t("insights.techPay")} style={{ ...cardStyle, gap: "var(--space-md)" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-md)" }}>
        <div style={{ flex: 1, minInlineSize: 0 }}>
          <h2 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>
            {t("insights.techPay")}
          </h2>
          <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>
            {techPaySubtitle(month)}
          </p>
        </div>
        {showExport ? (
          <Button variant="ghost" disabled={!canExport} onPress={onExport}>
            <Icon name="download" size={16} />
            {exporting ? t("insights.exporting") : t("insights.techPayExport")}
          </Button>
        ) : null}
      </div>
      <ExportResult banner={banner} onRetry={onRetryExport} />
      <Body view={view} rows={rows} onRetry={onRetry} />
    </section>
  );
}
