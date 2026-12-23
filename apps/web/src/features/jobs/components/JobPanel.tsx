// The job's panel for any page (B469): the drawer with its Estimate card. Give it `useJobPanel`'s view.
import { EstimateCard } from "../../estimates";
import type { JobPanelView } from "../hooks/use-job-panel";
import { JobDrawer, type JobDrawerProps } from "./JobDrawer";

export type JobPanelProps = Pick<
  JobDrawerProps,
  "timeZone" | "back" | "returnTo" | "isFromCustomer" | "onClose"
> & { view: JobPanelView };

export function JobPanel({ view, ...place }: JobPanelProps) {
  const { openJob, estimatesOf, late: _, ...parts } = view;
  return (
    <JobDrawer
      {...parts}
      {...place}
      job={openJob}
      estimate={
        estimatesOf === null
          ? undefined
          : (jobId, status) => (
              <EstimateCard key={jobId} businessId={estimatesOf} jobId={jobId} status={status} />
            )
      }
    />
  );
}
