// `/insights`: This month (design web reports-and-payroll, states from 07). Read only.
import type { MonthInsights } from "@jovi/shared";
import { t } from "../../../i18n";
import {
  AppLink,
  Banner,
  buttonStyle,
  EmptyState,
  ErrorState,
  OfflineBanner,
  PageHeader,
} from "../../ui";
import { highlightCards } from "../breakdowns";
import { compareHref, sameMonthLastYear } from "../compare";
import { ExportButton } from "../components/ExportButton";
import { ExportResult } from "../components/ExportResult";
import { Highlights } from "../components/Highlights";
import { InsightTiles, InsightTilesLoading } from "../components/InsightTiles";
import { MonthMenu } from "../components/MonthMenu";
import { drillTargets } from "../drill-links";
import { useInsights } from "../hooks/use-insights";
import type { TechPayProps } from "../hooks/use-tech-pay";
import {
  type ExportBanner,
  type InsightsState,
  insightTiles,
  monthBefore,
  monthName,
} from "../insights";
import { BreakdownCards, type BreakdownsProps } from "./insights-breakdowns";
import { TechPayCards } from "./insights-tech-pay";

/** The month chip, then "vs {last month}" and "Compare…" (design This month). */
function MonthChips({
  month,
  ...menu
}: { month: string } & Omit<Parameters<typeof MonthMenu>[0], "shown">) {
  const before = monthBefore(month);
  return (
    <div
      style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "var(--space-md)" }}
    >
      <MonthMenu shown={month} {...menu} />
      <AppLink href={compareHref(month, before)} style={buttonStyle("ghost")}>
        {t("insights.vsMonth", { month: monthName(before, "short") })}
      </AppLink>
      <AppLink href={compareHref(month, sameMonthLastYear(month))} style={buttonStyle("ghost")}>
        {t("insights.compareLink")}
      </AppLink>
    </div>
  );
}

type CardsProps = BreakdownsProps & TechPayProps;

type BodyProps = CardsProps & {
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
  ...cards
}: BodyProps) {
  const shown = month && state !== "empty" ? month : null;
  const ready = shown && cards.breakdownsView === "ready" ? cards.breakdowns : undefined;
  const highlights = ready ? highlightCards(ready) : [];
  // B266: each highlight card opens its value's jobs.
  const highlightDrills = ready ? drillTargets(ready).highlights : {};
  return (
    <>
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
      {month ? (
        <MonthChips
          month={month.month}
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
      {shown ? <Highlights cards={highlights} drills={highlightDrills} /> : null}
      {shown ? <InsightTiles tiles={insightTiles(shown)} /> : null}
      {shown ? <BreakdownCards {...cards} /> : null}
      {shown ? <TechPayCards month={shown.month} {...cards} /> : null}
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
  building,
  canExport,
  banner,
  onMenu,
  onPick,
  onExport,
  onRetryExport,
  onRetry,
  ...cards
}: CardsProps & {
  month: MonthInsights | undefined;
  state: InsightsState;
  choices: string[];
  menuOpen: boolean;
  /** `export.run` and `job.view_all` in the business; else no button. */
  showExport: boolean;
  exporting: boolean;
  /** A queued export of this month or year is building (B303). */
  building?: boolean;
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
        {...cards}
      />
    </>
  );
}

/** `/insights`: one month of the business in numbers against the month before (F9, F12). */
export function InsightsPage() {
  return <InsightsPanel {...useInsights()} />;
}
