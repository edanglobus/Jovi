// Under a tech's next job: their other jobs, then the ones they closed today (B864).
import type { ComponentProps } from "react";
import type { EarnedToday } from "../../insights";
import { LaterJobs } from "../../tech-job";
import { DoneToday } from "./DoneToday";

type Props = ComponentProps<typeof LaterJobs> & {
  earned: EarnedToday | null | undefined;
  /** What they earned is on the page already. */
  isQuiet: boolean;
};

export function RestOfDay({ earned, isQuiet, ...props }: Props) {
  return (
    <>
      <LaterJobs {...props} />
      {earned ? <DoneToday earned={earned} isSumShown={isQuiet} /> : null}
    </>
  );
}
