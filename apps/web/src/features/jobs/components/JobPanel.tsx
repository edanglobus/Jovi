// The job's panel for any page (B469): the drawer with its estimate and invoice. Give it `useJobPanel`'s view.
import { DrawerPapers } from "@jovi/ui/web";
import { EstimateCard } from "../../estimates";
import { InvoiceCard } from "../../invoices";
import type { JobPanelView } from "../hooks/use-job-panel";
import { JobDrawer, type JobDrawerProps } from "./JobDrawer";

export type JobPanelProps = Pick<
  JobDrawerProps,
  "timeZone" | "back" | "returnTo" | "isFromCustomer" | "otherBusiness" | "onClose"
> & { view: JobPanelView };

export function JobPanel({ view, ...place }: JobPanelProps) {
  const { openJob, documentsOf, canSeeCustomer, late: _, ...parts } = view;
  // Their pages name the business when it isn't the first one, which they open by themselves.
  const linkBusiness = place.otherBusiness?.id;
  return (
    <JobDrawer
      {...parts}
      {...place}
      job={openJob}
      documents={
        documentsOf === null
          ? undefined
          : (job) => (
              <DrawerPapers key={job.id}>
                <EstimateCard
                  businessId={documentsOf}
                  jobId={job.id}
                  status={job.status}
                  linkBusiness={linkBusiness}
                />
                <InvoiceCard
                  businessId={documentsOf}
                  job={job}
                  canSeeCustomer={canSeeCustomer}
                  linkBusiness={linkBusiness}
                />
              </DrawerPapers>
            )
      }
    />
  );
}
