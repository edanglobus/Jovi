// What the invoice page reads (B563): the job, its invoice, the business's zone, and for a draft the email
// it goes to.
import { type HeldInvoice, type JobDetail, versionsOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline } from "../../auth";
import { businessTimeZoneQuery } from "../../shell";
import { emailOptions, type InvoiceIds, invoiceOptions, jobOptions } from "../invoice-read";

export interface ReadyPage {
  state: "ready";
  job: JobDetail;
  held: HeldInvoice;
  timeZone: string;
  /** null: the customer has none; undefined: not known, or not theirs to see. */
  email: string | null | undefined;
}
export type InvoicePageRead =
  | { state: "loading" | "failed" | "offline" | "noJob"; readAgain: () => void }
  | ReadyPage;

export function useInvoicePage(ids: InvoiceIds, canSeeCustomer: boolean): InvoicePageRead {
  const job = useQuery(jobOptions(api.call, ids));
  const held = useQuery(invoiceOptions(api.call, ids));
  const zone = useQuery(businessTimeZoneQuery(ids.businessId));
  const customerId = (canSeeCustomer && job.data?.customer?.id) || null;
  // Only a draft still goes to it: a sent one says where it went.
  const hasDraft = versionsOf(held.data).some(({ status }) => status === "draft");
  const email = useQuery({
    ...emailOptions(api.call, ids, customerId ?? ""),
    enabled: customerId !== null && hasDraft,
  });
  const needed = [job, held, zone];
  const readAgain = () => {
    for (const read of needed) if (read.isError) void read.refetch();
  };

  if (job.data === null || held.data === null) return { state: "noJob", readAgain };
  if (job.data && held.data && zone.data) {
    return {
      state: "ready",
      job: job.data,
      held: held.data,
      timeZone: zone.data,
      email: customerId === null ? undefined : email.data,
    };
  }
  const missing = needed.filter((read) => read.data === undefined && read.isError);
  if (missing.length === 0) return { state: "loading", readAgain };
  return { state: missing.some((read) => isOffline(read.error)) ? "offline" : "failed", readAgain };
}
