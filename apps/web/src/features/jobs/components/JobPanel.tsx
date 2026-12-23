// The job's panel for any page (B469): the drawer with its Estimate and Invoice cards. Give it `useJobPanel`'s view.
import { Fragment } from "react";
import { EstimateCard } from "../../estimates";
import { InvoiceCard } from "../../invoices";
import type { JobPanelView } from "../hooks/use-job-panel";
import { JobDrawer, type JobDrawerProps } from "./JobDrawer";

export type JobPanelProps = Pick<
  JobDrawerProps,
  "timeZone" | "back" | "returnTo" | "isFromCustomer" | "onClose"
> & { view: JobPanelView };

export function JobPanel({ view, ...place }: JobPanelProps) {
  const { openJob, documentsOf, late: _, ...parts } = view;
  return (
    <JobDrawer
      {...parts}
      {...place}
      job={openJob}
      documents={
        documentsOf === null
          ? undefined
          : (jobId, status) => (
              <Fragment key={jobId}>
                <EstimateCard businessId={documentsOf} jobId={jobId} status={status} />
                <InvoiceCard businessId={documentsOf} jobId={jobId} status={status} />
              </Fragment>
            )
      }
    />
  );
}
