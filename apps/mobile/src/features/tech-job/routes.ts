// Where the tech job screens live, for router.push or replace.
export const offerRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/offer/[jobId]", params: { jobId, businessId } }) as const;

export const jobRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/job/[jobId]", params: { jobId, businessId } }) as const;
