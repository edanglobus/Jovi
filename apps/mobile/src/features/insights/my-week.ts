// A tech's My week (B462, design/v4/insights/phone-my-week.png): the read, and what the page shows: each
// day's jobs and how their pay adds up. Spec: agent-os/specs/2026-12-23-2125-phone-my-month
import { addDays, getOwnWeek, type OwnWeek, weekStart } from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
import {
  askOwn,
  dollars,
  exact,
  failedBody,
  fullDay,
  isRefused,
  letterWeekday,
  loadingBody,
  longWeekday,
  type OwnAsk,
  ownPayKey,
  ownPayLife,
  payLine,
  type Read,
  refusedBody,
  shortDay,
  shortDollars,
  showDollars,
  sizeOf,
  staleLine,
} from "./own-pay";

/** A day from an address; null when it is none. */
export const dayOrNull = (day: string | null | undefined): string | null =>
  day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : null;

export const ownWeekOptions = (ask: OwnAsk & { day: string | null }) => {
  const { call, userId, businessId, day, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...ownPayKey(userId), "week", businessId, day],
    enabled: canOpen && isFront,
    queryFn: () =>
      askOwn(
        (when) =>
          call(getOwnWeek, { query: when === null ? { businessId } : { businessId, day: when } }),
        day,
        "day",
      ),
    ...ownPayLife,
  });
};

const WEEK = 7;
const DOLLAR = 100;

/** "Dec 14 to 20", "Dec 28 to Jan 3". */
function rangeOf(from: string, to: string): string {
  const isSameMonth = from.slice(0, 7) === to.slice(0, 7);
  return t("myWeek.range", {
    from: shortDay(from),
    to: isSameMonth ? Number(to.slice(-2)) : shortDay(to),
  });
}

/** "12 jobs, $13 less than the week before". */
function againstBefore({ jobsDone, earningsCents, before, isRunning }: OwnWeek): string {
  if (jobsDone === 0) return t(isRunning ? "myWeek.noJobsYet" : "myWeek.noJobs");
  const jobs = t("myMonth.jobs", { count: jobsDone });
  if (!before) return jobs;
  const difference = earningsCents - before.earningsCents;
  const words = { jobs, before: t(isRunning ? "myWeek.sameDays" : "myWeek.weekBefore") };
  if (Math.abs(difference) < DOLLAR) return t("myWeek.same", words);
  return t(difference < 0 ? "myWeek.less" : "myWeek.more", {
    ...words,
    amount: showDollars(Math.round(Math.abs(difference) / DOLLAR)),
  });
}

function weekBody(week: OwnWeek, stale: string | null) {
  const biggest = Math.max(...week.days.map(({ earningsCents }) => earningsCents));
  return {
    kind: "week" as const,
    stale,
    earned: {
      topic: t("myWeek.earned"),
      title: exact(week.earningsCents),
      line: againstBefore(week),
      columns: week.days.map(({ day, earningsCents, jobs }) => {
        const top = day === week.bestDay;
        const worked = jobs.length > 0;
        return {
          id: day,
          label: letterWeekday(day),
          title: worked
            ? t("myMonth.day", {
                day: fullDay(day),
                amount: dollars(earningsCents),
                jobs: t("myMonth.jobs", { count: jobs.length }),
              })
            : t("myMonth.dayNoJobs", { day: fullDay(day) }),
          top,
          ...(worked && { value: shortDollars(earningsCents) }),
          bars: [
            {
              id: day,
              tone: top ? ("solid" as const) : ("light" as const),
              size: sizeOf(earningsCents, biggest),
            },
          ],
        };
      }),
    },
    days: week.days
      .filter(({ jobs }) => jobs.length > 0)
      .reverse()
      .map(({ day, earningsCents, jobs }) => ({
        id: day,
        title: `${longWeekday(day)} ${Number(day.slice(-2))}`,
        amount: exact(earningsCents),
        rows: jobs.map((job) => ({
          id: job.jobId,
          title: job.jobTypeName,
          line: payLine(job),
          amount: exact(job.earningsCents),
        })),
      })),
  };
}

export type WeekBody = ReturnType<typeof weekBody>;

function bodyOf({ data, errorCode, isPending }: Read<OwnWeek>) {
  if (isRefused(data)) return refusedBody();
  if (data) return weekBody(data, staleLine(errorCode));
  return isPending ? loadingBody() : failedBody(errorCode);
}

export function myWeekPage({ read, day }: { read: Read<OwnWeek>; day: string | null }) {
  const week = read.data && !isRefused(read.data) ? read.data : null;
  // The one asked shows its name while it loads.
  const from = week?.from ?? (day && weekStart(day));
  return {
    week: {
      label: from ? rangeOf(from, addDays(from, WEEK - 1)) : t("myWeek.thisWeek"),
      previous: from ? addDays(from, -WEEK) : null,
      next: from && week && !week.isRunning ? addDays(from, WEEK) : null,
    },
    body: bodyOf(read),
  };
}

export type MyWeekPage = ReturnType<typeof myWeekPage>;
