import { StartPage } from "@jovi/ui";
import { t } from "../../../i18n";
import { AppLogo, Mascot } from "../../brand";

/** The same picture and place as the phone's own start screen in app.json, so nothing jumps from one to the other. */
export function OpeningPage({ isLeaving }: { isLeaving?: boolean }) {
  return (
    <StartPage
      picture={<Mascot pose="wave" size="start" />}
      logo={<AppLogo />}
      line={t("app.starting")}
      isLeaving={isLeaving}
    />
  );
}
