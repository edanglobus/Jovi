// Appearance (B672, B673): the look, clock and background of this browser. Nothing here asks the API or needs an action.
import { t } from "../../../i18n";
import { BackgroundCard, ClockCard, LookCard, NewLookCard } from "../../appearance";
import { SettingsHeader } from "../components/SettingsHeader";

export function AppearancePage() {
  return (
    <>
      <SettingsHeader picked="appearance" />
      <NewLookCard />
      <LookCard />
      <ClockCard />
      <BackgroundCard />
      <p className="appearance-note">{t("settings.appearance.onlyYou")}</p>
    </>
  );
}
