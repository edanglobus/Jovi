import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, Dialog, muted, text } from "../../ui";

const box: CSSProperties = {
  alignSelf: "stretch",
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xs)",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-md)",
  background: "var(--color-background)",
  textAlign: "start",
};

export type EraseDialogProps = {
  /** First name, or the phone for a nameless person. */
  name: string;
  busy: boolean;
  /** The failed erase's reason; the confirm stays open. */
  failed: string | null;
  onKeep: () => void;
  onConfirm: () => void;
};

/**
 * Team / Erase / Confirm (design 222:11965): the safe choice first. Plain props, so the drawer
 * (B282) and Past members (B305) share one confirm.
 */
export function EraseDialog({ name, busy, failed, onKeep, onConfirm }: EraseDialogProps) {
  return (
    <Dialog title={t("team.erase.confirmTitle", { name })} onClose={onKeep}>
      <p style={{ ...text("body"), ...muted, margin: 0 }}>{t("team.erase.confirmBody")}</p>
      <div style={box}>
        <p style={{ ...text("headline"), margin: 0 }}>{t("team.erase.what")}</p>
        <p style={{ ...text("subhead"), margin: 0 }}>{t("team.erase.whatData", { name })}</p>
      </div>
      {failed ? (
        <p role="alert" style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
          {failed}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: "var(--space-sm)", alignSelf: "flex-end" }}>
        <Button variant="ghost" onPress={onKeep} disabled={busy}>
          {t("team.erase.keep")}
        </Button>
        <Button variant="danger" onPress={onConfirm} disabled={busy}>
          {t("team.erase.confirm")}
        </Button>
      </div>
    </Dialog>
  );
}
