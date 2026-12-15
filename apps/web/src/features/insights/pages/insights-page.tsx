// `/insights`: This month (design web reports-and-payroll, states from 07). Read only.
import type { MonthInsights } from "@jovi/shared";
import { t } from "../../../i18n";
import { Banner, EmptyState, ErrorState, OfflineBanner, PageHeader } from "../../ui";
import { ExportButton } from "../components/ExportButton";
import { InsightTiles, InsightTilesLoading } from "../components/InsightTiles";
import { MonthMenu } from "../components/MonthMenu";
import { useInsights } from "../hooks/use-insights";
import { type ExportBanner, type InsightsState, insightTiles, monthName } from "../insights";

type BodyProps = {
  month: MonthInsights | undefined;
  state: InsightsState;
  choices: string[];
  menuOpen: boolean;
  banner: ExportBanner | null;
  onMenu: (open: boolean) => void;
  onPick: (month: string) => void;
  onRetryExport: () => void;
  onRetry: () => void;
};

/** Banners above the held numbers, the month chip, then the tiles or the empty state. */
function InsightsBody({
  month,
  state,
  choices,
  menuOpen,
  banner,
  onMenu,
  onPick,
  onRetryExport,
  onRetry,
}: BodyProps) {
  return (
    <>
      {banner ? (
        <Banner
          type={banner.type}
          title={banner.title}
          body={banner.body}
          action={banner.retry ? { label: t("ui.error.retry"), onPress: onRetryExport } : undefined}
        />
      ) : null}
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("insights.stale")}
          body={t("insights.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: onRetry }}
        />
      ) : null}
      {month ? (
        <MonthMenu
          shown={month.month}
          choices={choices}
          open={menuOpen}
          onOpen={onMenu}
          onPick={onPick}
        />
      ) : null}
      {month && state === "empty" ? (
        <EmptyState
          icon="chart"
          title={t("insights.empty")}
          body={t("insights.emptyBody")}
          action={{ label: t("insights.changeRange"), onPress: () => onMenu(true) }}
        />
      ) : null}
      {month && state !== "empty" ? <InsightTiles tiles={insightTiles(month)} /> : null}
    </>
  );
}

/** The page without hooks (data and state come in). */
export function InsightsPanel({
  month,
  state,
  choices,
  menuOpen,
  showExport,
  exporting,
  canExport,
  banner,
  onMenu,
  onPick,
  onExport,
  onRetryExport,
  onRetry,
}: {
  month: MonthInsights | undefined;
  state: InsightsState;
  choices: string[];
  menuOpen: boolean;
  /** `export.run` and `job.view_all` in the business; else no button. */
  showExport: boolean;
  exporting: boolean;
  canExport: boolean;
  banner: ExportBanner | null;
  onMenu: (open: boolean) => void;
  onPick: (month: string) => void;
  onExport: () => void;
  onRetryExport: () => void;
  onRetry: () => void;
}) {
  const header = (
    <PageHeader
      title={month ? monthName(month.month) : t("insights.title")}
      subtitle={t("insights.subtitle")}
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
  if (state === "loading") {
    return (
      <>
        {header}
        <InsightTilesLoading />
      </>
    );
  }
  if (state === "error" || (state !== "offline" && !month)) {
    return (
      <>
        {header}
        <ErrorState title={t("insights.error")} onRetry={onRetry} />
      </>
    );
  }
  return (
    <>
      {header}
      <InsightsBody
        month={month}
        state={state}
        choices={choices}
        menuOpen={menuOpen}
        banner={banner}
        onMenu={onMenu}
        onPick={onPick}
        onRetryExport={onRetryExport}
        onRetry={onRetry}
      />
    </>
  );
}

/** `/insights`: one month of the business in numbers against the month before (F9, F12). */
export function InsightsPage() {
  return <InsightsPanel {...useInsights()} />;
}
