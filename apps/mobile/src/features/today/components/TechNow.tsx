// The top of a tech's Today: their next job, or what they earned so far when nothing is left (B864).
import type { ComponentProps } from "react";
import type { EarnedToday } from "../../insights";
import { NothingWaiting } from "./NothingWaiting";
import { TodayNextJob } from "./TodayNextJob";

type Props = ComponentProps<typeof TodayNextJob> & {
  /** Undefined while it is read. Null: there is still something to do, or it is not known what they earned. */
  quiet: EarnedToday | null | undefined;
};

export function TechNow({ quiet, ...props }: Props) {
  if (quiet === null) return <TodayNextJob {...props} />;
  // The gray shape, so the card does not change its words a moment later.
  if (!quiet) return <TodayNextJob {...props} tech={{ ...props.tech, day: undefined }} />;
  const hasNextJob = Boolean(props.tech.day?.next);
  return (
    <>
      <NothingWaiting earned={quiet} hasNextJob={hasNextJob} />
      {hasNextJob ? <TodayNextJob {...props} /> : null}
    </>
  );
}
