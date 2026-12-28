// Which buttons the panel's footer has in the new look (B905): the one next step, else the person who can say
// when. Permissions are for display only: the API checks each call.
import type { JobStatus, MovableStatus } from "@jovi/shared";
import { isHeld } from "./assign";
import { type FooterButton, panelFooter } from "./footer";

export type LookButton = FooterButton | "step" | "call";
type Input = Parameters<typeof panelFooter>[0] & {
  /** The signed-in person does this job. */
  isMine: boolean;
  /** `job.update_status`. */
  canStep: boolean;
  /** Somebody else has it, and there is a number to call. */
  canCall: boolean;
};

/** The next step of a person's own job; null: closing it, or nothing. */
export const ownStep = (status: JobStatus): MovableStatus | null =>
  status === "accepted" ? "on_the_way" : status === "on_the_way" ? "arrived" : null;

export function lookFooter({ isMine, canStep, canCall, ...input }: Input): {
  main: LookButton | null;
  others: LookButton[];
} {
  const { main, others } = panelFooter(input);
  const { status } = input;
  if (!isHeld(status)) return { main, others };
  const closes = main === "close";
  const isStep = isMine && canStep && ownStep(status) !== null;
  const next = isStep ? "step" : canCall && !isMine ? "call" : null;
  if (next === null) return { main, others };
  // Before anybody is there a close is not what comes next, so it stands beside it.
  if (closes && status === "arrived") return { main, others: [...others, next] };
  return { main: next, others: closes ? [...others, "close"] : others };
}
