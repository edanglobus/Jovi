import { t } from "../../../i18n";
import { Banner, OfflineBanner } from "../../ui";
import type { CalendarPageState } from "../calendar";

/** The offline or "Couldn't refresh" banner above a held day or week; nothing otherwise. */
export function StateBanner({ state, onRetry }: { state: CalendarPageState; onRetry: () => void }) {
  if (state === "offline") return <OfflineBanner onRetry={onRetry} />;
  if (state !== "stale") return null;
  return (
    <Banner
      type="warning"
      title={t("calendar.stale")}
      body={t("calendar.staleBody")}
      action={{ label: t("ui.error.retry"), onPress: onRetry }}
    />
  );
}
