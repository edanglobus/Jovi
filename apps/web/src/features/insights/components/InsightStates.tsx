// What an Insights page shows around its cards: no access, loading, error, offline and a failed reload,
// in one place so every page says the same.
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Banner, EmptyState, ErrorState, OfflineBanner } from "../../ui";
import type { InsightsState } from "../insights";
import { InsightsLoading } from "./Loading";

export function InsightStates({
  state,
  onRetry,
  result,
  children,
}: {
  state: InsightsState;
  onRetry: () => void;
  /** What an export says, over the rest. */
  result?: ReactNode;
  /** The cards; null while nothing is held. */
  children: ReactNode;
}) {
  if (state === "no_access") {
    return (
      <EmptyState icon="user" title={t("insights.noAccess")} body={t("insights.noAccessBody")} />
    );
  }
  if (state === "loading") return <InsightsLoading />;
  if (state === "error" || (state !== "offline" && !children)) {
    return <ErrorState isPage title={t("insights.error")} onRetry={onRetry} />;
  }
  return (
    <>
      {result}
      {state === "offline" ? <OfflineBanner onRetry={onRetry} /> : null}
      {state === "stale" ? (
        <Banner
          type="warning"
          title={t("insights.stale")}
          body={t("insights.staleBody")}
          action={{ label: t("ui.error.retry"), onPress: onRetry }}
        />
      ) : null}
      {children ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
          {children}
        </div>
      ) : null}
    </>
  );
}
