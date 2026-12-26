// Why an assign or an offer failed, in words (B377). None of them names a tech.
import { t } from "../../i18n";

export function failureText(code: string): string {
  switch (code) {
    case "service_unavailable":
      return t("whoTakesIt.noAnswer");
    case "validation_failed":
      return t("whoTakesIt.cantTake");
    case "tech_busy":
      return t("whoTakesIt.lateBusy");
    case "job_not_open":
      return t("whoTakesIt.takenNoName");
    case "illegal_status_change":
      return t("whoTakesIt.changed");
    case "not_found":
    case "permission_denied":
      return t("whoTakesIt.gone");
    default:
      return t("errors.general");
  }
}
