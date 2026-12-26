// What the estimate page reads (B334): the job, its estimate, the business's zone and the email, and for
// a new estimate the job's tax rate (B719), else the business's saved one (B487).
import type { HeldEstimate } from "@jovi/shared";
import { isJobOpen, type JobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { customerEmailQuery, taxRateQuery, useBusinessDay, useOnline } from "../../ui";
import { estimateQuery, jobQuery } from "../api";

export type NotReadyState = "loading" | "failed" | "offline" | "no_job";
export type JobEstimateView =
  | { state: NotReadyState }
  | {
      state: "ready";
      job: JobDetail;
      held: HeldEstimate;
      timeZone: string;
      /** The tax rate a new estimate starts with, in basis points; undefined: none. */
      startRate: number | undefined;
      /** null: the customer has none; undefined: not known (loading, or not theirs to see). */
      email: string | null | undefined;
      /** The last read failed; what shows is from before. */
      isStale: boolean;
    };

export function useJobEstimate(
  businessId: string,
  jobId: string,
  { canSeeCustomer, canReadRate }: { canSeeCustomer: boolean; canReadRate: boolean },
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
  const isNew = held.data?.newest === null && !!job.data && isJobOpen(job.data.status);
  const jobRate = job.data?.taxBasisPoints ?? null;
  const needsRate = canReadRate && isNew && jobRate === null;
  const rate = useQuery({ ...taxRateQuery(businessId), enabled: needsRate });
  // The form waits for it: a slow read must not make an estimate without tax.
  const lacksRate = needsRate && rate.data === undefined;
  const readAgain = () => {
    void job.refetch();
    void held.refetch();
    if (lacksRate) void rate.refetch();
    if (day.timeZone === null) day.retry();
  };

  const isFailed = job.isError || held.isError;
  const view = (): JobEstimateView => {
    if (job.data === null || held.data === null) return { state: "no_job" };
    if (job.data && held.data && day.timeZone !== null && !lacksRate) {
      return {
        state: "ready",
        job: job.data,
        held: held.data,
        timeZone: day.timeZone,
        startRate: jobRate ?? rate.data ?? undefined,
        email: email.data,
        isStale: isFailed,
      };
    }
    if (!online) return { state: "offline" };
    const isRateFailed = lacksRate && rate.isError;
    return { state: isFailed || isRateFailed || day.zone === "failed" ? "failed" : "loading" };
  };
  return { online, view: view(), readAgain };
}
