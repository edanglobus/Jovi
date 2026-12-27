// Where "Who should take it?" lives (Expo Router), and who may open it. Display only: the API
// checks each call. Spec: agent-os/specs/2026-12-23-1046-who-should-take-it
import {
  activeJobStatuses,
  type BusinessActions,
  type JobStatus,
  waitsForTech,
} from "@jovi/shared";

/** Assigning needs `job.assign`; the sheet's job read needs `job.view_all`. */
export function canOpenWhoTakesIt(businessId: string, businesses: BusinessActions): boolean {
  const actions = businesses[businessId] ?? [];
  return actions.includes("job.assign") && actions.includes("job.view_all");
}

/** The sheet's route, or null when the job must have no Assign button. */
export const whoTakesItRoute = (
  job: { id: string; status: JobStatus },
  businessId: string,
  businesses: BusinessActions,
) =>
  waitsForTech(job.status) && canOpenWhoTakesIt(businessId, businesses)
    ? ({ pathname: "/who-takes-it/[jobId]", params: { jobId: job.id, businessId } } as const)
    : null;

/** A tech holds it: accepted, on the way or arrived. */
export const isHeld = (status: JobStatus): boolean =>
  (activeJobStatuses as readonly JobStatus[]).includes(status);

/** On the way or arrived: taking the job away is asked first (B786). */
export const isUnderway = (status: JobStatus): boolean =>
  status === "on_the_way" || status === "arrived";

/** The same sheet for a job a tech holds. */
export const changeRoute = (jobId: string, businessId: string) =>
  ({
    pathname: "/who-takes-it/[jobId]",
    params: { jobId, businessId, change: "yes" },
  }) as const;

/** The same sheet, to move the job to another tech or take it back (B786); null: no Change button. */
export const changeTechRoute = (
  job: { id: string; status: JobStatus },
  businessId: string,
  businesses: BusinessActions,
) =>
  isHeld(job.status) && canOpenWhoTakesIt(businessId, businesses)
    ? changeRoute(job.id, businessId)
    : null;
