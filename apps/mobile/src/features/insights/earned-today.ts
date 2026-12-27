// What a tech earned today at all their employers, job by job (B864). Only today's part of My week's
// reads, so pay is worked out nowhere else. Spec: agent-os/specs/2026-12-27-1335-today-talks
import { businessClock, isRefused, type OwnJobPay, type OwnWeek, type Refused } from "@jovi/shared";
import { ownWeekOptions } from "./my-week";
import type { OwnAsk } from "./own-pay";

/** A job the owner closes while Today is open counts by itself, and so does midnight. */
const REFRESH_MS = 60_000;

/** This week, as on Money, read again while Today is in front. */
export const earnedTodayOptions = ({
  isFocused,
  ...ask
}: Omit<OwnAsk, "canOpen"> & { isFocused: boolean }) => ({
  ...ownWeekOptions({ ...ask, day: null, canOpen: true }),
  refetchInterval: ask.isFront && isFocused ? REFRESH_MS : (false as const),
});

export interface EarnedToday {
  earningsCents: number;
  /** Last closed first. `timeZone`: its business's. */
  jobs: (OwnJobPay & { timeZone: string })[];
}

/** One employer's week as it was read. */
export interface WeekRead {
  data: OwnWeek | Refused | undefined;
  /** The last read failed, so what is kept may be old. */
  isFailed: boolean;
}

/**
 * Null: a week is missing, so there is no sum (never a part of one). The day is each business's own by
 * the clock and not the answer's: at midnight it starts at 0, also in a week read before.
 */
export function earnedToday(weeks: readonly WeekRead[], now: Date): EarnedToday | null {
  const read: OwnWeek[] = [];
  for (const { data, isFailed } of weeks) {
    if (isRefused(data)) continue;
    if (!data || isFailed) return null;
    read.push(data);
  }
  if (read.length === 0) return null;
  const todays = read.map(({ days, timeZone }) => {
    const today = businessClock(now, timeZone).day;
    const day = days.find((one) => one.day === today);
    return {
      earningsCents: day?.earningsCents ?? 0,
      jobs: (day?.jobs ?? []).map((job) => ({ ...job, timeZone })),
    };
  });
  return {
    earningsCents: todays.reduce((sum, one) => sum + one.earningsCents, 0),
    jobs: todays
      .flatMap(({ jobs }) => jobs)
      .sort((a, b) => Date.parse(b.closedAt) - Date.parse(a.closedAt)),
  };
}
