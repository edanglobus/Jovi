import { t } from "../../../i18n";
import { Button, muted, phoneText, TextField, text } from "../../ui";
import type { SentInvite } from "../hooks/use-team-actions";

/** After a 201: the join link to send yourself (ADR 0020, no SMS in V0). Shown only now. */
export function InviteLink({
  sent,
  copied,
  onCopy,
  onDone,
}: {
  sent: SentInvite;
  copied: boolean;
  onCopy: () => void;
  onDone: () => void;
}) {
  return (
    <>
      <p style={{ ...text("body"), ...muted, margin: 0 }}>
        {t("team.link.body", { name: sent.name, phone: phoneText(sent.phone) })}
      </p>
      <TextField label={t("team.link.label")} value={sent.link} readOnly />
      <div style={{ display: "flex", gap: "var(--space-sm)", alignSelf: "flex-end" }}>
        <Button variant="ghost" onPress={onCopy}>
          {copied ? t("team.link.copied") : t("team.link.copy")}
        </Button>
        <Button onPress={onDone}>{t("team.link.done")}</Button>
      </div>
    </>
  );
}
