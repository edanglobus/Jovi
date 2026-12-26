import { t } from "../../i18n";
import { Banner } from "./Banner";
import { waitTime } from "./email-wait";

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
  return (
    <Banner
      type="warning"
      title={
        version === undefined ? t("priced.emailWaits") : t("priced.versionEmailWaits", { version })
      }
      body={t("priced.emailWaitsBody", waitTime(until, timeZone))}
    />
  );
}
