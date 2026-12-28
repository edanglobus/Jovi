// The one next step of a job a person does themselves (F3), on its page and in the lists. The API keeps the legal order.
import type { JobStatus, MovableStatus } from "@jovi/shared";
import { type TextKey, t } from "../../i18n";

export interface NextStep {
  label: TextKey;
  /** "close": the button opens the close screen (B19) instead of moving the status. */
  to: MovableStatus | "close";
}

export function nextStep(status: JobStatus): NextStep | null {
  switch (status) {
    case "accepted":
      return { label: "techJob.onMyWay", to: "on_the_way" };
    case "on_the_way":
      return { label: "techJob.arrived", to: "arrived" };
    case "arrived":
      return { label: "techJob.closeJob", to: "close" };
    default:
      return null;
  }
}

const WORDS: Partial<Record<NextStep["to"], TextKey>> = { arrived: "jobPage.imHere" };

/** The button's words in the new look. */
export const stepWords = ({ to, label }: NextStep): string => t(WORDS[to] ?? label);

/** If a step or a close of a job is still on this phone. */
export interface WaitingJobs {
  has(jobId: string): boolean;
}

/** A step pressed in a list, away from the job's page. */
export interface JobMove {
  businessId: string;
  jobId: string;
  to: NextStep["to"];
  /** Where to go after On my way; null: not known here. */
  address: string | null;
}
