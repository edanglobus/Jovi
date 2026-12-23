// "Are you sure?" after a correction below the parts cost (B267, design
// jobs-job-drawer-amount-below-parts 222:11271) or before a close below it (B321). Cancel keeps
// what was typed; the other button sends it anyway.
import { t } from "../../../i18n";
import { Button, Dialog, muted, OverPanel, text } from "../../ui";

export function PartsConfirmDialog({
  body,
  anyway,
  disabled,
  onCancel,
  onAnyway,
}: {
  body: string;
  /** "Save anyway", "Close anyway". */
  anyway: string;
  /** It can't be sent now: in flight, or the job changed. */
  disabled: boolean;
  onCancel: () => void;
  onAnyway: () => void;
}) {
  return (
    <OverPanel>
      <Dialog title={t("jobs.correct.partsTitle")} onClose={onCancel}>
        <p style={{ ...text("body"), ...muted, margin: 0 }}>{body}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)" }}>
          <Button variant="ghost" onPress={onCancel}>
            {t("jobs.correct.cancel")}
          </Button>
          <Button onPress={onAnyway} disabled={disabled}>
            {anyway}
          </Button>
        </div>
      </Dialog>
    </OverPanel>
  );
}
