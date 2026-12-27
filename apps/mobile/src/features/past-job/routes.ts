// Where Past job lives (Expo Router), so other features link to it without knowing its path.
// Spec: agent-os/specs/2026-12-21-0631-close-photo-view

export const pastJobRoute = (jobId: string, businessId: string) =>
  ({ pathname: "/past-job/[jobId]", params: { jobId, businessId } }) as const;

/** The sheet that fixes a closed job's price. */
export const fixAmountRoute = (jobId: string, businessId: string) =>
  ({ pathname: "/past-job/fix/[jobId]", params: { jobId, businessId } }) as const;
