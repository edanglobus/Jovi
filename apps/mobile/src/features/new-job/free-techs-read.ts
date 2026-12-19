// The Pick techs read's key (B145): by business and job, so a switch to another business never
// shows the old one's techs. Own file so vitest can test it without the shell door (expo).
// Spec: agent-os/specs/2026-12-19-1520-new-job-hook-tests
export const freeTechsKey = (businessId: string, jobId: string | undefined) =>
  ["newJob.freeTechs", businessId, jobId] as const;
