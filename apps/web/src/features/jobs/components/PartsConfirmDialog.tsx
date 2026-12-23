// "Are you sure?" after a correction below the parts cost (B267, design
// jobs-job-drawer-amount-below-parts 222:11271). Cancel keeps the typed amount; Save anyway resends.
import { t } from "../../../i18n";
import { Button, Dialog, muted, OverPanel, text } from "../../ui";
import type { CorrectionView } from "../hooks/use-correction";

export function PartsConfirmDialog({ correction }: { correction: CorrectionView }) {
  if (!correction.shown || correction.partsConfirm === null) return null;
  return (
    <OverPanel>
      <Dialog title={t("jobs.correct.partsTitle")} onClose={correction.onCancelParts}>
        <p style={{ ...text("body"), ...muted, margin: 0 }}>
          {t("jobs.correct.partsBody")} {correction.partsConfirm}
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--space-sm)" }}>
          <Button variant="ghost" onPress={correction.onCancelParts}>
            {t("jobs.correct.cancel")}
          </Button>
          <Button onPress={correction.onConfirmParts} disabled={correction.saving}>
            {t("jobs.correct.saveAnyway")}
          </Button>
        </div>
      </Dialog>
    </OverPanel>
  );
}
