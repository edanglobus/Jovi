// The customer of each job on the schedule, for Today and My schedule.
import { isRefused, type JobWork, type ScheduleJob } from "@jovi/shared";
import { useQueries } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { scheduledWorkOptions } from "../schedule-read";
import { readSavedJobWork } from "./phone-reads";

/** Each job when it comes to the page, which also saves it for offline. A refusal is an answer. */
export function useWorks(jobs: readonly ScheduleJob[]): ReadonlyMap<string, JobWork | null> {
  const userId = useSignedIn()?.userId ?? "";
  const view = { focused: useIsFocused(), appActive: useAppActive() };
  return useQueries({
    queries: jobs.map((job) => scheduledWorkOptions(readSavedJobWork, userId, job, view)),
    combine: (reads) =>
      new Map(
        reads.flatMap(({ data }, index) => {
          const id = jobs[index]?.id;
          if (!id || !data) return [];
          return [[id, isRefused(data) ? null : data.value] as const];
        }),
      ),
  });
}
