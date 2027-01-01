// Where a tap on a job goes, the same on Jobs and Today. Display only: the API checks again.
import { activeJobStatuses, type BusinessActions, type JobListItem } from "@jovi/shared";
import { ownerJobRoute } from "../owner-job";
import { pastJobRoute } from "../past-job";

/**
 * The business Jobs and History show until a business picker exists (B41): the first by id that the
 * person runs, else the first they work for. Their work elsewhere is on Today and My schedule.
 */
export function jobsBusiness(businesses: BusinessActions): string | null {
  const ids = Object.keys(businesses).sort();
  return ids.find((id) => seesAll(businesses[id] ?? [])) ?? ids[0] ?? null;
}

/** Opens Jobs with its Unpaid chip on: Jobs reads `view` once and takes it away. */
export const UNPAID_VIEW = "unpaid";
export const unpaidJobsRoute = { pathname: "/jobs", params: { view: UNPAID_VIEW } } as const;

/** The signed-in person, and the job page's route (the tech-job door loads React Native). */
export interface Me {
  userId: string;
  jobRoute: (
    businessId: string,
    jobId: string,
  ) => {
    readonly pathname: "/job/[jobId]";
    readonly params: { jobId: string; businessId: string };
  };
}

/** Sees every job of the business; anyone else only their own. */
export const seesAll = (actions: readonly string[]) => actions.includes("job.view_all");

/**
 * Where a tap on a row goes, or null. An open job opens Owner job (B187) for someone who sees
 * every job and manages the team; a done or canceled job opens Past job (B316) for anyone who sees
 * every job. A tech's own active job opens the job page (B368), by the rule of its read, getJobWork.
 * The rest opens nothing. Routes come from their features' doors.
 */
export function jobRowRoute(
  { id, status, techId }: Pick<JobListItem, "id" | "status" | "techId">,
  actions: readonly string[],
  businessId: string,
  me: Me,
) {
  const canSeeAll = seesAll(actions);
  if (canSeeAll && (status === "done" || status === "canceled"))
    return pastJobRoute(id, businessId);
  const isOpen = status !== "done" && status !== "canceled";
  if (canSeeAll && isOpen && actions.includes("team.manage")) return ownerJobRoute(id, businessId);
  const isActive = activeJobStatuses.some((one) => one === status);
  const isMine = techId === me.userId && actions.includes("job.update_status");
  return isActive && isMine ? me.jobRoute(businessId, id) : null;
}
