// What the estimate page reads (B485): the job, its estimate, the business's zone, the email for who
// may see it, and for a new estimate the business's tax rate (B597).
import { type HeldEstimate, isJobOpen } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline } from "../../auth";
import { businessTimeZoneQuery } from "../../shell";
import {
  type EstimateIds,
  type EstimateJob,
  emailOptions,
  estimateOptions,
  jobOptions,
  rateOptions,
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
  const rate = useQuery({ ...rateOptions(api.call, ids), enabled: isNew });
  // The form waits for the rate: a slow read must not make an estimate without tax.
  const needed = isNew ? [job, held, zone, rate] : [job, held, zone];
  const readAgain = () => {
    for (const read of needed) if (read.isError) void read.refetch();
  };

  if (job.data === null || held.data === null) return { state: "noJob", readAgain };
  if (job.data && held.data && zone.data && (!isNew || rate.data !== undefined)) {
    return {
      state: "ready",
      job: job.data,
      held: held.data,
      timeZone: zone.data,
      startRate: rate.data ?? undefined,
      email: customerId === null ? undefined : email.data,
    };
  }
  const missing = needed.filter((read) => read.data === undefined && read.isError);
  if (missing.length === 0) return { state: "loading", readAgain };
  return { state: missing.some((read) => isOffline(read.error)) ? "offline" : "failed", readAgain };
}
