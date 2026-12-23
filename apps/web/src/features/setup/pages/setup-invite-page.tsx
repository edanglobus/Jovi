// Business setup's invite step (B290). Thin: the form is features/ui's, as in Team (B479).
import { TextLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AuthCard, authStyles } from "../../auth";
import { InviteBody } from "../../ui";
import { useSetupInvite } from "../hooks/use-setup-invite";

/** Design: design/web/new-business-setup-team-and-roles/setup-invite-first-technician-step-3.png (no role chips; the v4 look is B472). */
export function SetupInvitePage() {
  const { invite, leave } = useSetupInvite();
  const isReady = invite.step === "ready";
  return (
    <AuthCard title={t("setUpInvite.title")}>
      <div>
        <p style={authStyles.subtitle}>{t("setUpInvite.subtitle")}</p>
        {/* Drawn empty too: a screen reader reads out only what changes in a line it knows. */}
        <p role="status" style={authStyles.subtitle}>
          {invite.step === "form" ? null : invite.line}
        </p>
      </div>
      {invite.onBack ? (
        <TextLink align="start" icon="chevron-back" onClick={invite.onBack}>
          {t("team.ready.title")}
        </TextLink>
      ) : null}
      <form
        style={authStyles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (isReady) leave();
          else invite.main.onPress();
        }}
      >
        <InviteBody invite={invite} />
        <button type="submit" disabled={invite.main.busy} style={authStyles.button}>
          {isReady ? t("team.ready.done") : invite.main.label}
        </button>
        {invite.step === "form" ? (
          <button type="button" onClick={leave} style={authStyles.link}>
            {t("setUpInvite.skip")}
          </button>
        ) : null}
      </form>
    </AuthCard>
  );
}
