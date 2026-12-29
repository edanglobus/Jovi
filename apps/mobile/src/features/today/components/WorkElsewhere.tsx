// The owner's own jobs in a business they don't run (B899): those are on no board of theirs.
import type { ComponentProps } from "react";
import { LaterJobs } from "../../tech-job";
import { TodayNextJob } from "./TodayNextJob";

type Props = ComponentProps<typeof TodayNextJob> & {
  /** False while one note says for two parts that they didn't load. */
  isRead: boolean;
};

export function WorkElsewhere({ tech, isRead, onDoNow }: Props) {
  return (
    <>
      {isRead && (tech.day?.next || tech.problem) ? (
        <TodayNextJob tech={tech} onDoNow={onDoNow} />
      ) : null}
      <LaterJobs day={tech.day} onDoNow={onDoNow} />
    </>
  );
}
