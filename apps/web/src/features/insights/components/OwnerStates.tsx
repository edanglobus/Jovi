// What Insights and one tech's page show around their cards (B460): no access, loading, error,
// empty, offline and a failed reload, in one place so both say the same.
import type { OwnerInsights } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Banner, EmptyState, ErrorState, OfflineBanner } from "../../ui";
import type { OwnerPage } from "../hooks/use-owner-insights";
import { ExportResult } from "./ExportResult";
import { InsightsLoading } from "./Loading";

export function OwnerStates({
  page,
  header,
  children,
}: {
  page: OwnerPage;
  header: ReactNode;
  children: (insights: OwnerInsights) => ReactNode;
}) {
  return (
    <>
      {header}
      <Body page={page}>{children}</Body>
    </>
  );
}

function Body({
  page: { state, insights, month, banner, onRetryExport, onRetry },
  children,
}: {
  page: OwnerPage;
  children: (insights: OwnerInsights) => ReactNode;
}) {
  if (state === "no_access") {
    return (
      <EmptyState icon="user" title={t("insights.noAccess")} body={t("insights.noAccessBody")} />
    );
  }
  if (state === "loading") return <InsightsLoading />;
  if (state === "error" || (state !== "offline" && !insights)) {
    return <ErrorState title={t("insights.error")} onRetry={onRetry} />;
  }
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
      {insights && state === "empty" ? (
        <EmptyState
          icon="chart"
          title={t("insights.empty")}
          body={t("insights.emptyBody")}
          action={{ label: t("insights.changeRange"), onPress: () => month.onOpen(true) }}
        />
      ) : null}
      {insights && state !== "empty" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
          {children(insights)}
        </div>
      ) : null}
    </>
  );
}
