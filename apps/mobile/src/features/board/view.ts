// What every card of the board needs to word itself, and whether a tap on a job leads anywhere.

import type { BoardJob, BusinessActions, PermissionKey } from "@jovi/shared";
import type { Me } from "../job-routes";
import type { WaitingJobs } from "../job-steps";
import { jobActions } from "./job-actions";

export interface BoardView {
  /** When the board was read: minutes count from then. */
  now: Date;
  businessId: string;
  businesses: BusinessActions;
  me: Me;
  /** Jobs whose move or close is still on this phone: where they stand is not known here. */
  waiting?: WaitingJobs;
}

export const may = ({ businesses, businessId }: BoardView, action: PermissionKey): boolean =>
  businesses[businessId]?.includes(action) ?? false;

/** The job whose Job actions a tap opens, or null when the person may do nothing there. */
export const tapJob = (
  job: BoardJob | undefined,
  { businessId, businesses, me }: BoardView,
): BoardJob | null => (job && jobActions(job, businessId, businesses, me) ? job : null);
