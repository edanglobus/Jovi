// Business setup step 3 (B290). Thin: the state is `use-setup-invite.ts`, the checks features/ui.
import { t } from "../../../i18n";
import { AuthCard, authStyles } from "../../auth";
import { InviteLink, TextField } from "../../ui";
import { useSetupInvite } from "../hooks/use-setup-invite";

/** API limit for an invite's name. */
const NAME_MAX = 80;

/** Design: design/web/new-business-setup-team-and-roles/setup-invite-first-technician-step-3.png (no SMS, no role chips). */
export function SetupInvitePage() {
  const invite = useSetupInvite();
  return (
    <AuthCard title={t("setUpInvite.title")} logoInCard>
      <p style={authStyles.subtitle}>{t("setUpInvite.subtitle")}</p>
      {invite.sent ? (
        <InviteLink
          sent={invite.sent}
          copied={invite.copied}
          onCopy={invite.copy}
          onDone={invite.done}
        />
      ) : (
        <form
          style={authStyles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void invite.send();
          }}
        >
          <TextField
            label={t("team.invite.phone")}
            value={invite.form.phone}
            placeholder={t("team.invite.phonePlaceholder")}
            inputMode="tel"
            error={invite.lines.phone}
            onChange={invite.setPhone}
          />
          <TextField
            label={t("team.invite.name")}
            value={invite.form.name}
            maxLength={NAME_MAX}
            error={invite.lines.name}
            onChange={invite.setName}
          />
          <TextField
            label={t("team.invite.share")}
            value={invite.form.share}
            placeholder={t("team.invite.shareHint")}
            hint={t("setUpInvite.shareHint")}
            inputMode="numeric"
            error={invite.lines.share}
            onChange={invite.setShare}
          />
          {invite.failed ? (
            <p role="alert" style={authStyles.error}>
              {invite.failed}
            </p>
          ) : null}
          <button type="submit" disabled={invite.busy} style={authStyles.button}>
            {t("team.invite.send")}
          </button>
          <button type="button" onClick={invite.skip} style={authStyles.link}>
            {t("setUpInvite.skip")}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
