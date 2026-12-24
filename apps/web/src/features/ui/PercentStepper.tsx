// The whole-percent stepper (− <percent>% +), moved down from the member drawer so the job
// drawer's Tech share row uses the same one (B260, design team-member-drawer-turned-on).

import { Icon } from "@jovi/ui/web";
import { t } from "../../i18n";

export function PercentStepper({
  percent,
  onStep,
  disabled = false,
}: {
  percent: number;
  onStep: (delta: number) => void;
  disabled?: boolean;
}) {
  return (
    <span className="percent-stepper">
      <button
        type="button"
        aria-label={t("ui.percent.lower")}
        disabled={disabled}
        onClick={() => onStep(-1)}
      >
        <Icon name="minus" size={18} />
      </button>
      <span className="percent-stepper-value">{t("ui.percent.value", { percent })}</span>
      <button
        type="button"
        aria-label={t("ui.percent.raise")}
        disabled={disabled}
        onClick={() => onStep(1)}
      >
        <Icon name="plus" size={18} />
      </button>
    </span>
  );
}
