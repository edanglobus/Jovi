// The whole-percent stepper (− <percent>% +), moved down from the member drawer so the job
// drawer's Tech share row uses the same one (B260, design team-member-drawer-turned-on).

import { Icon } from "@jovi/ui/web";
import type { CSSProperties } from "react";
import { t } from "../../i18n";
import { text } from "./styles";

const stepStyle: CSSProperties = {
  display: "flex",
  padding: "var(--space-xs)",
  border: "none",
  background: "none",
  color: "var(--color-accent)",
  cursor: "pointer",
};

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
    <span style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
      <button
        type="button"
        aria-label={t("ui.percent.lower")}
        disabled={disabled}
        onClick={() => onStep(-1)}
        style={stepStyle}
      >
        <Icon name="minus" size={18} />
      </button>
      <span style={{ ...text("headline"), minInlineSize: "3em", textAlign: "center" }}>
        {t("ui.percent.value", { percent })}
      </span>
      <button
        type="button"
        aria-label={t("ui.percent.raise")}
        disabled={disabled}
        onClick={() => onStep(1)}
        style={stepStyle}
      >
        <Icon name="plus" size={18} />
      </button>
    </span>
  );
}
