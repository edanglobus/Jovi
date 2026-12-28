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

export const STEP_WORDS: Record<StepColor, string> = {
  needsTech: "text-step-needs-tech-text",
  waiting: "text-step-waiting-text",
  accepted: "text-step-accepted-text",
  onTheWay: "text-step-on-the-way-text",
  arrived: "text-step-arrived-text",
  done: "text-step-done-text",
  late: "text-step-late-text",
};
