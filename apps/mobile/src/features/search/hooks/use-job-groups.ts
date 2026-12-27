// The groups of the Jobs tab. The same answer gives the same groups at each draw, so a letter in the
// search box draws no row again (../components/JobGroup.tsx).
import type { BusinessActions } from "@jovi/shared";
import { useMemo } from "react";
import { jobRoute } from "../../tech-job";
import { type JobRowGroup, jobGroups, ownRows } from "../jobs-tab";
import type { useJobsList } from "./use-jobs-list";

type Reader = { businessId: string; businesses: BusinessActions; userId: string };

export function useJobGroups(
  { state, table, own, ctx, readAt }: ReturnType<typeof useJobsList>,
  { businessId, businesses, userId }: Reader,
): JobRowGroup[] {
  const isReady = state === "ready";
  const timeZone = ctx?.timeZone;
  return useMemo(() => {
    const view = { now: new Date(readAt), businessId, businesses, me: { userId, jobRoute } };
    if (isReady && table) return jobGroups(table, view);
    if (isReady && own && timeZone) {
      return [{ id: "own", rows: ownRows(own.items, { ...view, timeZone }) }];
    }
    return [];
  }, [isReady, table, own, timeZone, readAt, businessId, businesses, userId]);
}
