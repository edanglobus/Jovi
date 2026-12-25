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

/** The job a link opened is gone or couldn't be read (B438); the list is shown all the same. */
export function LinkedJobBanner({ onRetry }: { onRetry: (() => void) | null }) {
  if (onRetry === null) return null;
  return (
    <Banner
      type="warning"
      title={t("jobs.linked.failed")}
      body={t("jobs.linked.failedBody")}
      action={{ label: t("ui.error.retry"), onPress: onRetry }}
    />
  );
}
