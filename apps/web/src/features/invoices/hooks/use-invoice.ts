// What the invoice page reads (B336): the job, its invoice and the business's zone.
import type { Invoice, JobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { customerEmailQuery, useBusinessDay, useOnline } from "../../ui";
import { invoiceQuery, jobQuery } from "../api";
import { type HeldInvoice, versionsOf } from "../invoices";

export type NotReadyState = "loading" | "failed" | "offline" | "no_job";
export type InvoiceView =
  | { state: NotReadyState }
  /** The job has none yet. */
  | { state: "no_invoice"; job: JobDetail; isStale: boolean }
  | {
      state: "ready";
      job: JobDetail;
      held: HeldInvoice;
      current: Invoice;
      timeZone: string;
      /** null: the customer has none; undefined: not known (loading, or not theirs to see). */
      email: string | null | undefined;
      /** The last read failed; what shows is from before. */
      isStale: boolean;
    };

export function useInvoice(
  businessId: string,
  jobId: string,
  canSeeCustomer: boolean,
): { online: boolean; view: InvoiceView; readAgain: () => void } {
  const online = useOnline();
  const job = useQuery(jobQuery(businessId, jobId));
  const held = useQuery(invoiceQuery(businessId, jobId));
  const day = useBusinessDay(businessId);
  const customerId = (canSeeCustomer && job.data?.customer?.id) || null;
  // Only a draft still goes to it: a sent one says where it went.
  const hasDraft = versionsOf(held.data).some((one) => one.status === "draft");
  const email = useQuery({
    ...customerEmailQuery(businessId, customerId ?? ""),
    enabled: customerId !== null && hasDraft,
  });
  const readAgain = () => {
    void job.refetch();
    void held.refetch();
    if (day.timeZone === null) day.retry();
  };

  const isFailed = job.isError || held.isError;
  const view = (): InvoiceView => {
    if (job.data === null || held.data === null) return { state: "no_job" };
    if (job.data && held.data?.current === null) {
      return { state: "no_invoice", job: job.data, isStale: isFailed };
    }
    if (job.data && held.data?.current && day.timeZone !== null) {
      return {
        state: "ready",
        job: job.data,
        held: held.data,
        current: held.data.current,
        timeZone: day.timeZone,
        email: email.data,
        isStale: isFailed,
      };
    }
    if (!online) return { state: "offline" };
    return { state: isFailed || day.zone === "failed" ? "failed" : "loading" };
  };
  return { online, view: view(), readAgain };
}
