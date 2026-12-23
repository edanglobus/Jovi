import { t } from "../../../i18n";
import { useLogOut } from "../hooks/use-log-out";
import { AuthCard } from "./AuthCard";
import { authStyles } from "./styles";

/** In place of the app once the session died after Log out was pressed: only the retry (B442). */
export function LogOutCard({ isLeaving }: { isLeaving: boolean }) {
  // Not `failed` of the hook: this card is mounted after the press, so the owner knows.
  const { logOut } = useLogOut();
  return (
    <AuthCard title={t("usePhoneApp.logOut")}>
      {isLeaving ? null : (
        <>
          <p role="alert" style={authStyles.error}>
            {t("logOut.failed")}
          </p>
          <p style={authStyles.subtitle}>{t("logOut.failedBody")}</p>
        </>
      )}
      <button
        type="button"
        disabled={isLeaving}
        onClick={() => void logOut()}
        style={authStyles.button}
      >
        {t("usePhoneApp.logOut")}
      </button>
    </AuthCard>
  );
}
