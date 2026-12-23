// What the estimate page reads (B334): the job, its estimate, the business's zone and the email.
import type { JobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { customerEmailQuery, useBusinessDay, useOnline } from "../../ui";
import { estimateQuery, jobQuery } from "../api";
import type { HeldEstimate } from "../estimates";

export type NotReadyState = "loading" | "failed" | "offline" | "no_job";
export type JobEstimateView =
  | { state: NotReadyState }
  | {
      state: "ready";
      job: JobDetail;
      held: HeldEstimate;
      timeZone: string;
      /** null: the customer has none; undefined: not known (loading, or not theirs to see). */
      email: string | null | undefined;
      /** The last read failed; what shows is from before. */
      isStale: boolean;
    };

export function useJobEstimate(
  businessId: string,
  jobId: string,
  canSeeCustomer: boolean,
): { online: boolean; view: JobEstimateView; readAgain: () => void } {
  const online = useOnline();
  const job = useQuery(jobQuery(businessId, jobId));
  const held = useQuery(estimateQuery(businessId, jobId));
  const day = useBusinessDay(businessId);
  const customerId = (canSeeCustomer && job.data?.customer?.id) || null;
  const email = useQuery({
    ...customerEmailQuery(businessId, customerId ?? ""),
    enabled: customerId !== null,
  });
  const readAgain = () => {
    void job.refetch();
    void held.refetch();
    if (day.timeZone === null) day.retry();
  };

  const isFailed = job.isError || held.isError;
  const view = (): JobEstimateView => {
    if (job.data === null || held.data === null) return { state: "no_job" };
    if (job.data && held.data && day.timeZone !== null) {
      return {
        state: "ready",
        job: job.data,
        held: held.data,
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
