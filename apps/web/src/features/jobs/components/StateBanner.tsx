import { t } from "../../../i18n";
import { Banner, OfflineBanner } from "../../ui";
import type { JobsPageState } from "../jobs";

/** The offline or "Couldn't refresh" banner above a held list; nothing otherwise. */
export function StateBanner({ state, onRetry }: { state: JobsPageState; onRetry: () => void }) {
  if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
  if (state !== "stale") return null;
  return (
    <Banner
      type="warning"
      title={t("jobs.stale")}
      body={t("jobs.staleBody")}
      action={{ label: t("ui.error.retry"), onPress: onRetry }}
    />
  );
}
