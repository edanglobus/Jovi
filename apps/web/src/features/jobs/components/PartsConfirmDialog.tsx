// "Are you sure?" after a correction below the parts cost (B267, design
// jobs-job-drawer-amount-below-parts 222:11271) or before a close below it (B321). Cancel keeps
// what was typed; the other button sends it anyway.
import { t } from "../../../i18n";
import { PanelCheck } from "../../ui";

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
    <PanelCheck
      title={t("jobs.correct.partsTitle")}
      description={body}
      stay={{ label: t("jobs.correct.cancel"), onPress: onCancel }}
      go={{ label: anyway, onPress: onAnyway, disabled }}
    />
  );
}
