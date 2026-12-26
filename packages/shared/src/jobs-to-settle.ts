// Jobs to settle (B670): what both apps decide about the list the API sends. Words are each app's own.
// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle
import type { JobsToSettle, JobToSettle, SettleGroup } from "./contract/ledger";

/** The filter over the list. */
export type SettleListSide = "all" | "techs" | "customers";

/** Jobs a group shows before "4 more jobs" is pressed. */
const SHOWN_FIRST = 2;
/** A customer waiting longer than this is late, the same age as Needs you on Today. */
const LATE_AFTER_DAYS = 7;

const KINDS: Record<SettleListSide, readonly string[]> = {
  all: ["customers", "tech"],
  techs: ["tech"],
  customers: ["customers"],
};

/** The groups to show, in the API's order. A kind this app doesn't know is skipped. */
export const settleGroupsOf = (list: JobsToSettle, side: SettleListSide): SettleGroup[] =>
  list.groups.filter((group) => KINDS[side].includes(group.kind));

/** An owner's balance can be open with no job behind it, so the groups say it, not the counts. */
export const isAllSettled = (list: JobsToSettle): boolean => list.groups.length === 0;

/** The filters to offer: Customers only when the person may see that group. */
export const settleListSides = (list: JobsToSettle): SettleListSide[] =>
  list.totals.customersOweCents === null ? ["all", "techs"] : ["all", "techs", "customers"];

/** The filter that is on: a side whose last group left falls back to all, so the page is never blank. */
export const settleSideOf = (list: JobsToSettle, picked: SettleListSide): SettleListSide =>
  settleGroupsOf(list, picked).length > 0 ? picked : "all";

/** `hidden`: how many more a press shows. `elsewhere`: how many the API did not send, once all it sent show. */
export function settleGroupJobs(
  group: SettleGroup,
  isOpen: boolean,
): { jobs: JobToSettle[]; hidden: number; elsewhere: number } {
  if (!isOpen && group.jobs.length > SHOWN_FIRST) {
    return {
      jobs: group.jobs.slice(0, SHOWN_FIRST),
      hidden: group.jobCount - SHOWN_FIRST,
      elsewhere: 0,
    };
  }
  return { jobs: group.jobs, hidden: 0, elsewhere: group.jobCount - group.jobs.length };
}

export const isLateToPay = (days: number): boolean => days > LATE_AFTER_DAYS;
