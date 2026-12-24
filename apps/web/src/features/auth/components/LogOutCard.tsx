import { Button, FormNote, FormPage } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import { useLogOut } from "../hooks/use-log-out";

/** In place of the app once the session died after Log out was pressed: only the retry (B442). */
export function LogOutCard({ isLeaving }: { isLeaving: boolean }) {
  // Not `failed` of the hook: this card is mounted after the press, so the owner knows.
  const { logOut } = useLogOut();
  return (
    <FormPage logo={<AppLogo />} title={t("usePhoneApp.logOut")}>
      {isLeaving ? null : (
        <div>
          <FormNote tone="error">{t("logOut.failed")}</FormNote>
          <FormNote>{t("logOut.failedBody")}</FormNote>
        </div>
      )}
      <Button size="xl" disabled={isLeaving} onClick={() => void logOut()}>
        {t("usePhoneApp.logOut")}
      </Button>
    </FormPage>
  );
}
