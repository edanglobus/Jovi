import { t } from "../../../i18n";
import { Button, Dialog, muted, TextField, text } from "../../ui";
import type { InviteView } from "../hooks/use-team-actions";
import { InviteLink } from "./InviteLink";

/** API limit for an invite's name. */
const NAME_MAX = 80;

/**
 * Invite a tech (design Invite person modal, Step 3 name field): phone, name and share, then the
 * join link. No role chips: V0 invites make technicians only.
 */
export function InviteDialog({ invite }: { invite: InviteView }) {
  if (!invite.open) return null;
  if (invite.sent) {
    return (
      <Dialog role="dialog" title={t("team.link.title")} onClose={invite.onClose}>
        <InviteLink
          sent={invite.sent}
          copied={invite.copied}
          onCopy={invite.onCopy}
          onDone={invite.onClose}
        />
      </Dialog>
    );
  }
  const { form, errors } = invite;
  return (
    <Dialog role="dialog" title={t("team.invite.title")} onClose={invite.onClose}>
      <p style={{ ...text("body"), ...muted, margin: 0 }}>{t("team.invite.body")}</p>
      {invite.failed ? (
        <p role="alert" style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
          {invite.failed}
        </p>
      ) : null}
      <TextField
        label={t("team.invite.phone")}
        value={form.phone}
        placeholder={t("team.invite.phonePlaceholder")}
        inputMode="tel"
        error={errors.phone}
        onChange={(value) => invite.onChange("phone", value)}
      />
      <TextField
        label={t("team.invite.name")}
        value={form.name}
        maxLength={NAME_MAX}
        error={errors.name}
        onChange={(value) => invite.onChange("name", value)}
      />
      <TextField
        label={t("team.invite.share")}
        value={form.share}
        placeholder={t("team.invite.shareHint")}
        inputMode="numeric"
        error={errors.share}
        onChange={(value) => invite.onChange("share", value)}
      />
      <div style={{ display: "flex", gap: "var(--space-sm)", alignSelf: "flex-end" }}>
        <Button variant="ghost" onPress={invite.onClose}>
          {t("team.invite.cancel")}
        </Button>
        <Button onPress={invite.onSend} disabled={!invite.canSend}>
          {t("team.invite.send")}
        </Button>
      </div>
    </Dialog>
  );
}
