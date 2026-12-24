// What Insights and one tech's page show around their cards (B460): the states of every Insights page,
// an export's result, and a month with no job.
import type { OwnerInsights } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { EmptyState } from "../../ui";
import type { OwnerPage } from "../hooks/use-owner-insights";
import { ExportResult } from "./ExportResult";
import { InsightStates } from "./InsightStates";

export function OwnerStates({
  page: { state, insights, month, banner, onRetryExport, onRetry },
  header,
  whenEmpty,
  children,
}: {
  page: OwnerPage;
  header: ReactNode;
  /** What still shows under "no jobs in this month". */
  whenEmpty?: (insights: OwnerInsights) => ReactNode;
  children: (insights: OwnerInsights) => ReactNode;
}) {
  const cards = (held: OwnerInsights) =>
    state === "empty" ? (
      <>
        <EmptyState
          icon="chart"
          title={t("insights.empty")}
          body={t("insights.emptyBody")}
          action={{ label: t("insights.changeRange"), onPress: () => month.onOpen(true) }}
        />
        {whenEmpty?.(held)}
      </>
    ) : (
      children(held)
    );
  return (
    <>
      {header}
      <InsightStates
        state={state}
        onRetry={onRetry}
        result={<ExportResult banner={banner} onRetry={onRetryExport} />}
      >
        {insights ? cards(insights) : null}
      </InsightStates>
    </>
  );
}
