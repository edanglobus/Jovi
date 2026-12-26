// What the estimate page reads (B485): the job, its estimate, the business's zone, the email for who
// may see it, and for a new estimate of a job with no rate the business's (B597).
import { type HeldEstimate, isJobOpen } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline } from "../../auth";
import { savedRateOptions } from "../../priced";
import { businessTimeZoneQuery } from "../../shell";
import {
  type EstimateIds,
  type EstimateJob,
  emailOptions,
  estimateOptions,
  jobOptions,
} from "../estimate-read";

export interface ReadyPage {
  state: "ready";
  job: EstimateJob;
  held: HeldEstimate;
  timeZone: string;
  /** The tax rate a new estimate starts with; undefined: none. */
  startRate: number | undefined;
  /** null: the customer has none; undefined: not known, or not theirs to see. */
  email: string | null | undefined;
}
export type EstimatePageRead =
  | { state: "loading" | "failed" | "offline" | "noJob"; readAgain: () => void }
  | ReadyPage;

/** The job's own rate, else the business's. `jobRate` undefined: no new estimate, so none is asked. */
function useStartRate(ids: EstimateIds, jobRate: number | null | undefined) {
  const isAsked = jobRate === null;
  const read = useQuery({ ...savedRateOptions(api.call, ids), enabled: isAsked });
  return {
    read,
    isAsked,
    isKnown: !isAsked || read.data !== undefined,
    value: jobRate ?? read.data,
  };
}

export function useEstimatePage(ids: EstimateIds, actions: readonly string[]): EstimatePageRead {
  const job = useQuery(jobOptions(api.call, ids, actions.includes("job.view_all")));
  const held = useQuery(estimateOptions(api.call, ids));
  const zone = useQuery(businessTimeZoneQuery(ids.businessId));
  const customerId = (actions.includes("customer.view") && job.data?.customerId) || null;
  const email = useQuery({
    ...emailOptions(api.call, ids, customerId ?? ""),
    enabled: customerId !== null,
  });
  const isNew = held.data?.newest === null && !!job.data && isJobOpen(job.data.status);
  const rate = useStartRate(ids, isNew ? job.data?.taxBasisPoints : undefined);
  // The form waits for the rate: a slow read must not make an estimate without tax.
  const needed = rate.isAsked ? [job, held, zone, rate.read] : [job, held, zone];
  const readAgain = () => {
    for (const read of needed) if (read.isError) void read.refetch();
  };

  if (job.data === null || held.data === null) return { state: "noJob", readAgain };
  if (job.data && held.data && zone.data && rate.isKnown) {
    return {
      state: "ready",
      job: job.data,
      held: held.data,
      timeZone: zone.data,
      startRate: rate.value ?? undefined,
      email: customerId === null ? undefined : email.data,
    };
  }
  const missing = needed.filter((read) => read.data === undefined && read.isError);
  if (missing.length === 0) return { state: "loading", readAgain };
  return { state: missing.some((read) => isOffline(read.error)) ? "offline" : "failed", readAgain };
}
