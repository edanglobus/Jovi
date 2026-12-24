// The next job and later today on a tech's Today: the schedule, what waits on the phone, and the
// customer of each of today's jobs. Rules live in ../tech-today.ts.
import { isRefused, type JobWork, orRefused, type ScheduleJob } from "@jovi/shared";
import { useQueries } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useSignedIn } from "../../auth";
import { readSavedJobWork, useMySchedule } from "../../my-schedule";
import { useAppActive } from "../../shell";
import { jobsToRead, scheduleProblem, techToday } from "../tech-today";
import { useCloseOutbox } from "./use-close-outbox";

/** Each job once while it is on the page (which also saves it for offline). A refusal is an answer. */
function useWorks(jobs: readonly ScheduleJob[]): ReadonlyMap<string, JobWork | null> {
  const userId = useSignedIn()?.userId ?? "";
  const focused = useIsFocused();
  const appActive = useAppActive();
  return useQueries({
    queries: jobs.map(({ id, businessId }) => ({
      queryKey: ["todayWork", userId, businessId, id],
      queryFn: () => orRefused(() => readSavedJobWork(userId, businessId, id)),
      enabled: focused && appActive,
      staleTime: Number.POSITIVE_INFINITY,
      gcTime: 0,
    })),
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

/** `works` false: the person works no jobs, so nothing is asked. */
export function useTechDay(works: boolean) {
  const businesses = useSignedIn()?.businesses ?? {};
  const { schedule, earlier, state } = useMySchedule(works);
  const saved = useCloseOutbox()?.items ?? [];
  const { data, readAt: now, refetch } = schedule;
  const input = data && { now, schedule: data, earlier, saved };
  const read = useWorks(input ? jobsToRead(input) : []);
  return {
    schedule: data,
    earlier,
    /** Undefined while the schedule is not read. */
    day: input && techToday({ ...input, works: read, businesses }),
    problem: works ? scheduleProblem({ state, hasData: data !== undefined }) : null,
    refetch: () => void refetch(),
  };
}
