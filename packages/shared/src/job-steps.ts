// The steps a job goes through in the Servlex look (B894): one color, words and icon each, for both
// apps. Which jobs are late the API says (`needsYou`), so `jobStep` never answers late.
import type { JobStatus } from "./contract/jobs";
import type { TextEntry } from "./i18n/translator";
import { statusTexts, statusWord } from "./status-words";

/** In the order Today shows them: what is urgent first, done last. */
export const JOB_STEPS = [
  "late",
  "needs_tech",
  "offered",
  "accepted",
  "on_the_way",
  "arrived",
  "done",
] as const;
export type JobStep = (typeof JOB_STEPS)[number];

/** The name of a color in `step` of the tokens; `<color>Text` is for words. */
export type StepColor =
  | "late"
  | "needsTech"
  | "waiting"
  | "accepted"
  | "onTheWay"
  | "arrived"
  | "done";

export interface StepLook {
  /** A name in the icons of `@jovi/ui`. */
  icon: "clock" | "user" | "calendar" | "directions" | "map" | "check";
  color: StepColor;
}

export const STEP_LOOK: Record<JobStep, StepLook> = {
  late: { color: "late", icon: "clock" },
  needs_tech: { color: "needsTech", icon: "user" },
  offered: { color: "waiting", icon: "clock" },
  accepted: { color: "accepted", icon: "calendar" },
  on_the_way: { color: "onTheWay", icon: "directions" },
  arrived: { color: "arrived", icon: "map" },
  done: { color: "done", icon: "check" },
};

/** Both apps spread these into their `en.ts`. */
export const stepTexts = {
  ...statusTexts,
  "step.late": "Late",
  "step.offered": "Waiting for an answer",
} satisfies Record<string, TextEntry>;

/** The text key of a step's words. */
export const stepTextKey = (step: JobStep) =>
  step === "late" || step === "offered" ? (`step.${step}` as const) : (`status.${step}` as const);

/** Where a job stands now; null for a canceled one, which stands at none. */
export function jobStep(job: { status: JobStatus; offeredTo: number }): JobStep | null {
  const word = statusWord(job.status);
  if (word === "canceled") return null;
  return word === "needs_tech" && job.offeredTo > 0 ? "offered" : word;
}
