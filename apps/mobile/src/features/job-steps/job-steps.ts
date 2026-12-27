// The four steps of a job a tech has (B378), on the tech's page and the owner's.
import type { JobStatus } from "@jovi/shared";
import { t } from "../../i18n";

const STEPS = ["accepted", "on_the_way", "arrived", "done"] as const;

export interface JobSteps {
  /** The one line a screen reader hears. */
  label: string;
  names: string[];
  /** Counted from 1. */
  current: number;
}

/** Null for a status with no step: nobody has the job, or it was canceled. */
export function jobSteps(status: JobStatus): JobSteps | null {
  const names = STEPS.map((step) => t(`status.${step}`));
  const at = STEPS.findIndex((step) => step === status);
  const name = names[at];
  if (name === undefined) return null;
  const current = at + 1;
  return {
    label: t("techJob.step", { step: current, total: names.length, status: name }),
    names,
    current,
  };
}
