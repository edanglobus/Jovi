// What Today last told of the day, for the picture behind every page of an app
// (spec 2026-12-28-1000-full-page-backgrounds).
import { dayShare } from "./appearance";

/** The day's jobs still to do, and done or canceled. */
export type DayJobs = { toDo: number; closed: number };

export interface DayOnToday {
  /** Null while not known: no mascot. */
  jobs: DayJobs | null;
  /** The mascot already shows, or may soon, somewhere on Today: never two. */
  hasMascot: boolean;
}

export interface ShownDay {
  /** For the mascot; null while he may not stand in the picture. */
  jobs: DayJobs | null;
  /** The part of the day's jobs that is closed, 0 to 1. The last one known. */
  share: number;
}

export function createDayStore() {
  let shown: ShownDay = { jobs: null, share: 0 };
  const listeners = new Set<() => void>();
  const show = (next: ShownDay) => {
    shown = next;
    for (const tell of listeners) tell();
  };
  return {
    day: () => shown,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    tell: ({ jobs, hasMascot }: DayOnToday) =>
      show({ jobs: hasMascot ? null : jobs, share: jobs ? dayShare(jobs) : shown.share }),
    /** Today closed: he goes with it. */
    leave: () => show({ ...shown, jobs: null }),
  };
}
