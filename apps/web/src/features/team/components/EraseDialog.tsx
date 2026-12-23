import { Button, Dialog, FormNote } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { text } from "../../ui";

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
  returnTo?: () => HTMLElement | null;
  onKeep: () => void;
  onConfirm: () => void;
};

/**
 * Team / Erase / Confirm (design 222:11965): the safe choice first. Plain props, so the drawer
 * (B282) and Past members (B305) share one confirm.
 */
export function EraseDialog({ name, busy, failed, returnTo, onKeep, onConfirm }: EraseDialogProps) {
  return (
    <Dialog
      role="alertdialog"
      open
      returnTo={returnTo}
      onOpenChange={(open) => {
        if (!open) onKeep();
      }}
      title={t("team.erase.confirmTitle", { name })}
      description={t("team.erase.confirmBody")}
      footer={
        <>
          <Button size="sm" variant="secondary" onClick={onKeep} disabled={busy}>
            {t("team.erase.keep")}
          </Button>
          <Button size="sm" variant="destructive" onClick={onConfirm} disabled={busy}>
            {t("team.erase.confirm")}
          </Button>
        </>
      }
    >
      <div style={box}>
        <p style={{ ...text("headline"), margin: 0 }}>{t("team.erase.what")}</p>
        <p style={{ ...text("subhead"), margin: 0 }}>{t("team.erase.whatData", { name })}</p>
      </div>
      {failed ? <FormNote tone="error">{failed}</FormNote> : null}
    </Dialog>
  );
}
