import type { CSSProperties } from "react";
import { t } from "../../../i18n";
import { Button, Dialog, muted, text } from "../../ui";
import type { MemberView } from "../hooks/use-member";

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

/** Team / Erase / Confirm (design 222:11965): the safe choice first. */
export function EraseDialog({ view, name }: { view: MemberView; name: string }) {
  return (
    <Dialog title={t("team.erase.confirmTitle", { name })} onClose={view.onKeepData}>
      <p style={{ ...text("body"), ...muted, margin: 0 }}>{t("team.erase.confirmBody")}</p>
      <div style={box}>
        <p style={{ ...text("headline"), margin: 0 }}>{t("team.erase.what")}</p>
        <p style={{ ...text("subhead"), margin: 0 }}>{t("team.erase.whatPerson")}</p>
        <p style={{ ...text("subhead"), margin: 0 }}>{t("team.erase.whatGps")}</p>
      </div>
      {view.erase.failed ? (
        <p role="alert" style={{ ...text("subhead"), margin: 0, color: "var(--color-danger)" }}>
          {view.erase.failed}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: "var(--space-sm)", alignSelf: "flex-end" }}>
        <Button variant="ghost" onPress={view.onKeepData} disabled={view.busy}>
          {t("team.erase.keep")}
        </Button>
        <Button variant="danger" onPress={view.onConfirmErase} disabled={view.busy}>
          {t("team.erase.confirm")}
        </Button>
      </div>
    </Dialog>
  );
}
