// The bars over a step and the buttons under it.
import { Button } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import type { ImportStep } from "../hooks/use-import";

const STEPS = ["file", "columns", "names", "check"] as const;

export function StepBars({ step }: { step: ImportStep }) {
  const at = STEPS.indexOf(step === "rows" ? "check" : (step as (typeof STEPS)[number]));
  return (
    <ol className="import-steps" aria-label={t("imports.steps")}>
      {STEPS.map((one, index) => (
        <li
          key={one}
          data-state={index < at ? "past" : index === at ? "now" : "next"}
          aria-current={index === at ? "step" : undefined}
        >
          {t(`imports.step.${one}`)}
        </li>
      ))}
    </ol>
  );
}

export function StepFoot({
  line,
  onBack,
  children,
}: {
  /** What is left to do, or what we did. */
  line: ReactNode;
  onBack?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="import-foot">
      <p role="status">{line}</p>
      <div className="import-actions">
        {onBack ? (
          <Button variant="secondary" onClick={onBack}>
            {t("imports.back")}
          </Button>
        ) : null}
        {children}
      </div>
    </div>
  );
}
