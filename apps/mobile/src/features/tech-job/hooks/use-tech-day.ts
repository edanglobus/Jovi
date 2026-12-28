// The next job and later today on a tech's Today: the schedule, what waits on the phone, and the
// customer of each of today's jobs. Rules live in ../tech-today.ts.
import { isRefused, type JobWork, type ScheduleJob } from "@jovi/shared";
import { useQueries } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useSignedIn } from "../../auth";
import { readSavedJobWork, scheduledWorkOptions, useMySchedule } from "../../my-schedule";
import { useAppActive } from "../../shell";
import { jobsToRead, scheduleProblem, techToday } from "../tech-today";
import { useCloseOutbox } from "./use-close-outbox";

/** Each job when it comes to the page, which also saves it for offline. A refusal is an answer. */
function useWorks(jobs: readonly ScheduleJob[]): ReadonlyMap<string, JobWork | null> {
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

/** `isWorking` false: the person works no jobs, so nothing is asked. */
export function useTechDay(isWorking: boolean) {
  const businesses = useSignedIn()?.businesses ?? {};
  const { schedule, earlier, state } = useMySchedule(isWorking);
  const saved = useCloseOutbox()?.items ?? [];
  const { data, readAt: now, refetch } = schedule;
  const input = data && { now, schedule: data, earlier, saved };
  const works = useWorks(input ? jobsToRead(input) : []);
  const read = input && { ...input, works, businesses };
  return {
    /** What the day is made of, for the new look (../tech-day.ts). */
    read,
    schedule: data,
    earlier,
    /** Undefined while the schedule is not read. */
    day: read && techToday(read),
    problem: isWorking ? scheduleProblem({ state, hasData: data !== undefined }) : null,
    refetch: () => void refetch(),
  };
}
