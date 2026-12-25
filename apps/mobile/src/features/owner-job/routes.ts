// Where Owner job lives (Expo Router), so other features link to it without knowing its path.
// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens

export const ownerJobRoute = (jobId: string, businessId: string) =>
  ({ pathname: "/owner-job/[jobId]", params: { jobId, businessId } }) as const;

/** Close job (B522): the owner closes the job, also a tech's. */
export const ownerJobCloseRoute = (jobId: string, businessId: string) =>
  ({ pathname: "/owner-job/close/[jobId]", params: { jobId, businessId } }) as const;

/** Edit job (B273): the owner changes the job's time and length. */
export const ownerJobEditRoute = (jobId: string, businessId: string) =>
  ({ pathname: "/owner-job/edit/[jobId]", params: { jobId, businessId } }) as const;
