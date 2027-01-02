// The groups of the Jobs tab. The same answer gives the same groups at each draw, so a letter in the
// search box draws no row again (../components/JobGroup.tsx).
import type { BusinessActions } from "@jovi/shared";
import { useMemo } from "react";
import { useIsNewLook } from "../../appearance";
import { seesAll } from "../../job-routes";
import { useWorksAlone } from "../../shell";
import { jobRoute } from "../../tech-job";
import { type JobRowGroup, jobGroups, ownGroups, unpaidGroup } from "../jobs-tab";
import type { useJobsList } from "./use-jobs-list";

type Reader = {
  businessId: string;
  businesses: BusinessActions;
  userId: string;
  /** Only the jobs that are not paid. */
  isUnpaid: boolean;
};

export function useJobGroups(
  { state, table, own, isHeld, ctx, readAt, list }: ReturnType<typeof useJobsList>,
  { businessId, businesses, userId, isUnpaid }: Reader,
): JobRowGroup[] {
  const isReady = state === "ready";
  const timeZone = ctx?.timeZone;
  const hasMore = list.hasNextPage;
  // The rows of the filter before it are not all unpaid.
  const isNewLook = useIsNewLook();
  const isAlone = useWorksAlone(
    businessId,
    isNewLook && seesAll(businesses[businessId] ?? []) ? timeZone : undefined,
  );
  const isOneGroup = isNewLook && isUnpaid && !isHeld;
  return useMemo(() => {
    const view = {
      now: new Date(readAt),
      businessId,
      businesses,
      me: { userId, jobRoute },
      worksAlone: isAlone,
    };
    if (isReady && table) return isOneGroup ? unpaidGroup(table, view) : jobGroups(table, view);
    if (isReady && own && timeZone) {
      return ownGroups(own.items, { ...view, timeZone }, hasMore);
    }
    return [];
  }, [
    isReady,
    isOneGroup,
    table,
    own,
    timeZone,
    hasMore,
    readAt,
    businessId,
    businesses,
    userId,
    isAlone,
  ]);
}
