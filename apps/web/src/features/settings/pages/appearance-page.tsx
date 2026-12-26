// Appearance (B672, B673): the look and background of this browser. Nothing here asks the API or needs an action.
import { t } from "../../../i18n";
import { BackgroundCard, LookCard } from "../../appearance";
import { SettingsHeader } from "../components/SettingsHeader";

export function AppearancePage() {
  return (
    <>
      <SettingsHeader picked="appearance" />
      <LookCard />
      <BackgroundCard />
      <p className="appearance-note">{t("settings.appearance.onlyYou")}</p>
    </>
  );
}
