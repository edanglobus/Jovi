// Where the estimate of a job lives (Expo Router), so other features link to it without its path.
export const estimateRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/estimate/[jobId]", params: { jobId, businessId } }) as const;
