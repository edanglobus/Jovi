// The next job and later today on a tech's Today: the schedule, what waits on the phone, and the
// customer of each of today's jobs. Rules live in ../tech-today.ts.
import { useSignedIn } from "../../auth";
import { useMySchedule, useWorks } from "../../my-schedule";
import { jobsToRead, scheduleProblem, techToday } from "../tech-today";
import { useCloseOutbox } from "./use-close-outbox";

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
