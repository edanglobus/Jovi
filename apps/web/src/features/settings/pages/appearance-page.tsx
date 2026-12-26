// Appearance (B672): the look of this browser. Nothing here asks the API or needs an action.
import { t } from "../../../i18n";
import { LookCard } from "../../appearance";
import { SettingsHeader } from "../components/SettingsHeader";

export function AppearancePage() {
  return (
    <>
      <SettingsHeader picked="appearance" />
      <LookCard />
      <p className="appearance-note">{t("settings.appearance.onlyYou")}</p>
    </>
  );
}
