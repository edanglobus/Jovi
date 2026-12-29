// `/insights/compare`: Compare months (design web reports-and-payroll, states from 07). Read only.
import { Button, CompareTable } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner, EmptyState, ErrorState, OfflineBanner, PageHeader, text } from "../../ui";
import { type CompareCards, type CompareMonths, fullYearHref, sameMonthLastYear } from "../compare";
import { CardsLoading } from "../components/CardsRow";
import { ExportButton } from "../components/ExportButton";
import { ExportResult } from "../components/ExportResult";
import { InsightsCrumb } from "../components/InsightsCrumb";
import { CalculatingLine } from "../components/Loading";
import { MonthMenu } from "../components/MonthMenu";
import { PageLink } from "../components/PageLink";
import { type CompareMenu, useCompare } from "../hooks/use-compare";
import { type ExportBanner, type InsightsState, newsTone } from "../insights";

/** The months in one table: a row per number, the difference at its end. */
function MonthsTable({ cards: { a, b, difference, note } }: { cards: CompareCards }) {
  return (
    <CompareTable
      label={difference.subtitle ?? difference.title}
      columns={[
        { id: "a", title: a.title, line: a.subtitle },
        { id: "b", title: b.title, line: b.subtitle },
        { id: "difference", title: difference.title },
      ]}
      rows={difference.rows.map(({ key, label, value, news }, at) => {
        const tone = newsTone(news);
        return {
          id: key,
          label,
          cells: [
            { text: a.rows[at]?.value ?? "" },
            { text: b.rows[at]?.value ?? "" },
            { text: value, ...(tone && { tone }) },
          ],
        };
      })}
      note={note}
    />
  );
}

type ChipProps = {
  months: CompareMonths;
  choices: string[];
  menu: CompareMenu;
  onMenu: (open: CompareMenu) => void;
  onPick: (side: "a" | "b", month: string) => void;
  onShow: (months: CompareMonths) => void;
};

/**
 * Month A menu, "vs", month B menu, Same month last year (pressed while B is that), then Full year:
 * a link to the archive's year view of month A's year, never pressed (B239).
 */
function CompareChips({ months, choices, menu, onMenu, onPick, onShow }: ChipProps) {
  const lastYear = sameMonthLastYear(months.month);
  const pressed = months.with === lastYear;
  return (
    <div
      style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-sm)" }}
    >
      <MonthMenu
        shown={months.month}
        choices={choices}
        open={menu === "a"}
        onOpen={(open) => onMenu(open ? "a" : null)}
        onPick={(month) => onPick("a", month)}
      />
      <span style={{ ...text("subhead"), color: "var(--color-text-secondary)" }}>
        {t("insights.vs")}
      </span>
      <MonthMenu
        shown={months.with}
        choices={choices}
        open={menu === "b"}
        onOpen={(open) => onMenu(open ? "b" : null)}
        onPick={(month) => onPick("b", month)}
      />
      <Button
        variant="secondary"
        aria-pressed={pressed}
        onClick={() => onShow({ ...months, with: lastYear })}
      >
        {t("insights.sameMonthLastYear")}
      </Button>
      <PageLink href={fullYearHref(months.month)}>{t("insights.fullYear")}</PageLink>
    </div>
  );
}

/** The page without hooks (data and state come in). Export to Excel: both months (B239). */
export function ComparePanel({
  state,
  months,
  cards,
  showExport,
  exporting,
  canExport,
  banner,
  onExport,
  onRetryExport,
  onRetry,
  ...chips
}: Omit<ChipProps, "months"> & {
  state: InsightsState;
  months: CompareMonths | null;
  cards: CompareCards | null;
  /** `export.run` and `job.view_all` in the business; else no button. */
  showExport: boolean;
  exporting: boolean;
  canExport: boolean;
  banner: ExportBanner | null;
  onExport: () => void;
  onRetryExport: () => void;
  onRetry: () => void;
}) {
  const header = (
    <PageHeader
      eyebrow={<InsightsCrumb month={months?.month ?? null} here={t("insights.compareTitle")} />}
      title={t("insights.compareTitle")}
      subtitle={t("insights.compareSubtitle")}
      actions={
        state === "no_access" || !showExport ? undefined : (
          <ExportButton on={canExport} exporting={exporting} onPress={onExport} />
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
  if (state === "error" || (state !== "offline" && state !== "loading" && !cards)) {
    return (
      <>
        {header}
        <ErrorState isPage title={t("insights.error")} onRetry={onRetry} />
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
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xxl)" }}>
        {months ? <CompareChips months={months} {...chips} /> : null}
        {state === "loading" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
            <CalculatingLine />
            <CardsLoading kind="card" count={1} blockSize={320} />
          </div>
        ) : null}
        {state !== "loading" && cards ? <MonthsTable cards={cards} /> : null}
      </div>
    </>
  );
}

/** `/insights/compare`: two months of the business side by side (F12, F9). */
export function ComparePage() {
  return <ComparePanel {...useCompare()} />;
}
