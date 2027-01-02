// This week's schedule, read while a screen with it is in front (B138, B352). Plain TS, so the rule
// "a refused schedule leaves the screen" is tested without React.
import { type JobWork, type MySchedule, orRefused } from "@jovi/shared";
import { queryOptions, skipToken } from "@tanstack/react-query";
import type { Read } from "./saved-reads";
import { refreshEvery } from "./schedule";

/** Every read of the schedule and of the jobs before it: invalidate with it. */
export const scheduleKey = ["mySchedule"];

export const scheduleKeyOf = (userId: string | undefined) => [...scheduleKey, userId];

export const workKeyOf = (userId: string, job: { id: string; businessId: string }) => [
  ...scheduleKey,
  "work",
  userId,
  job.businessId,
  job.id,
];

/**
 * The customer of one job on it. Under the schedule's key, so it is read again with the schedule after a
 * change, and like it when the screen comes to the front: an edited phone must not stay on Call.
 */
export const scheduledWorkOptions = <Work = JobWork>(
  read: (userId: string, businessId: string, jobId: string) => Promise<Read<Work>>,
  userId: string,
  { id, businessId }: { id: string; businessId: string },
  view: { focused: boolean; appActive: boolean },
) =>
  queryOptions({
    queryKey: workKeyOf(userId, { id, businessId }),
    queryFn: () => orRefused(() => read(userId, businessId, id)),
    enabled: view.focused && view.appActive,
    staleTime: 0,
    gcTime: 0,
  });

export const scheduleOptions = (
  read: (userId: string) => Promise<Read<MySchedule>>,
  userId: string | undefined,
  view: { focused: boolean; appActive: boolean },
) =>
  queryOptions({
    queryKey: scheduleKeyOf(userId),
    // No `from`: the API starts at each business's today; days default to 7.
    queryFn: userId ? () => orRefused(() => read(userId)) : skipToken,
    // Back in front or back on screen: read at once, don't wait for the next tick.
    enabled: userId !== undefined && view.focused && view.appActive,
    refetchInterval: refreshEvery(view),
    staleTime: 0,
    // Addresses leave memory once the screen is gone.
    gcTime: 0,
  });
