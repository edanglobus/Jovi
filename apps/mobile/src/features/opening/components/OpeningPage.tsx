import { StartPage } from "@jovi/ui";
import { useEffect } from "react";
import { t } from "../../../i18n";
import { askLightClock } from "../../appearance";

/** Blue in Light and Dark, from the phone's own start screen in app.json until Today. */
export function OpeningPage({ isLeaving = false }: { isLeaving?: boolean }) {
  useEffect(() => (isLeaving ? undefined : askLightClock()), [isLeaving]);
  return <StartPage name={t("app.name")} line={t("auth.welcome.title")} isLeaving={isLeaving} />;
}
