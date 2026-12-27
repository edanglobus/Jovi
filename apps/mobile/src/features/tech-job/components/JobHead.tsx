// The head card of the job page (B378): the steps, who, what and when. The words come from ../job-page.ts.
import type { JobStatus, JobWork } from "@jovi/shared";
import { HeadCard } from "@jovi/ui";
import { jobSteps } from "../../job-steps";
import { headLine, headTitle } from "../job-page";
import { phoneZone } from "../when";

interface Props {
  work: JobWork;
  /** Where the tech is: a saved move's status wins over the job's own. */
  status: JobStatus;
}

export function JobHead({ work, status }: Props) {
  return (
    <HeadCard
      steps={jobSteps(status) ?? undefined}
      title={headTitle(work)}
      line={headLine(work, phoneZone(), new Date())}
    />
  );
}
