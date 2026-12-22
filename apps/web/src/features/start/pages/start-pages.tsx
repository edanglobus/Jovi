import { t } from "../../../i18n";
import { AppLogo } from "../../brand";

/** config.json failed: a plain message, no detail (the console has the bad names). */
export function StartErrorPage() {
  return (
    <main role="alert">
      <AppLogo />
      <h1>{t("start.error.title")}</h1>
      <p>{t("start.error.body")}</p>
    </main>
  );
}
