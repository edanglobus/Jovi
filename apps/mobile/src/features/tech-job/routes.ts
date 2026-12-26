// Where the tech job screens live, for router.push or replace.
export const offerRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/offer/[jobId]", params: { jobId, businessId } }) as const;

export const jobRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/job/[jobId]", params: { jobId, businessId } }) as const;

export type CloseMode = "done" | "canceled";

export const closeRoute = (businessId: string, jobId: string, mode: CloseMode) =>
  ({ pathname: "/close/[jobId]", params: { jobId, businessId, mode } }) as const;

/** B115: the Reason prompt for giving the job back. */
export const handBackRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/hand-back/[jobId]", params: { jobId, businessId } }) as const;

/** B802: the location page, opened from Me to change the answer. */
export const locationRoute = (businessId: string) =>
  ({ pathname: "/location/[businessId]", params: { businessId } }) as const;
