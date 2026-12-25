import { DEFAULT_LOCALE, formatDate, formatTime } from "@jovi/shared";
import { t } from "../../i18n";
import { Banner } from "./Banner";

/**
 * An email limit (ours or the provider's) holds back the email of an estimate or invoice (B525). No Resend: it goes out by
 * itself. `version`: the one it is about, when the page shows a draft over it.
 */
export function WaitingEmail({
  until,
  timeZone,
  version,
}: {
  until: string;
  timeZone: string;
  version?: number | undefined;
}) {
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return (
    <Banner
      type="warning"
      title={
        version === undefined ? t("priced.emailWaits") : t("priced.versionEmailWaits", { version })
      }
      body={t("priced.emailWaitsBody", {
        time: formatTime(until, zone),
        day: formatDate(until, { ...zone, show: "monthDay" }),
      })}
    />
  );
}
