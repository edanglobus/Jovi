// A step's color as classes, whole words so Tailwind finds them.
import type { StepColor } from "@jovi/shared";

export const STEP_FILL: Record<StepColor, string> = {
  needsTech: "bg-step-needs-tech",
  waiting: "bg-step-waiting",
  accepted: "bg-step-accepted",
  onTheWay: "bg-step-on-the-way",
  arrived: "bg-step-arrived",
  done: "bg-step-done",
  late: "bg-step-late",
};

/** A light one: a job that is over, or a step with no job, so what is still ahead stands out. */
export const STEP_TINT: Record<StepColor, string> = {
  needsTech:
    "bg-[color-mix(in_srgb,var(--color-step-needs-tech)_14%,var(--color-bg-surface))] text-step-needs-tech-text",
  accepted:
    "bg-[color-mix(in_srgb,var(--color-step-accepted)_14%,var(--color-bg-surface))] text-step-accepted-text",
  onTheWay:
    "bg-[color-mix(in_srgb,var(--color-step-on-the-way)_14%,var(--color-bg-surface))] text-step-on-the-way-text",
  arrived:
    "bg-[color-mix(in_srgb,var(--color-step-arrived)_14%,var(--color-bg-surface))] text-step-arrived-text",
  late: "bg-[color-mix(in_srgb,var(--color-step-late)_14%,var(--color-bg-surface))] text-step-late-text",
  done: "bg-[color-mix(in_srgb,var(--color-step-done)_14%,var(--color-bg-surface))] text-step-done-text",
  waiting:
    "bg-[color-mix(in_srgb,var(--color-step-waiting)_14%,var(--color-bg-surface))] text-step-waiting-text",
};

export const STEP_WORDS: Record<StepColor, string> = {
  needsTech: "text-step-needs-tech-text",
  waiting: "text-step-waiting-text",
  accepted: "text-step-accepted-text",
  onTheWay: "text-step-on-the-way-text",
  arrived: "text-step-arrived-text",
  done: "text-step-done-text",
  late: "text-step-late-text",
};
