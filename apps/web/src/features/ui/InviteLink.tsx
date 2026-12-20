// The join link after a sent invite (B103 Team dialog, B290 setup step 3), moved down from team.
import { t } from "../../i18n";
import { Button } from "./Button";
import type { SentInvite } from "./invite";
import { phoneText } from "./phone";
import { muted, text } from "./styles";
import { TextField } from "./TextField";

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
