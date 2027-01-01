// My schedule in the new look, in words (B949, design/v4/servlex-look): seven days, what is still open from before, then
// each day's jobs with the free time between them. Times are in each business's zone, never the phone's.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  addDays,
  DEFAULT_LOCALE,
  dateTimeFormat,
  formatDay,
  type JobStatus,
  type JobWork,
  type MySchedule,
  type ScheduleJob,
  type StepColor,
  shortAddress,
  statusWord,
} from "@jovi/shared";
import type { DotDay, JobRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import { commas, timeText } from "../job-words";
import { rowBusiness } from "./schedule";

const DAYS = 7;
const MINUTE_MS = 60_000;
/** A shorter break is the way to the next job. */
const LEAST_GAP_MS = 30 * MINUTE_MS;
export const BEFORE = "before";

export type LookRow =
  | ({ kind: "job"; id: string; job: ScheduleJob } & Pick<JobRowProps, "title" | "line" | "end">)
  | { kind: "gap"; id: string; text: string };

export interface LookGroup {
  /** The day, or `BEFORE`. */
  id: string;
  title: string;
  color: StepColor;
  /** How many jobs; not with none. */
  end?: string;
  rows: LookRow[];
}

interface Of {
  schedule: MySchedule;
  /** Null: every business. */
  businessId: string | null;
  earlier: readonly ScheduleJob[] | undefined;
  works: ReadonlyMap<string, JobWork | null>;
  /** The pressed day; null: today. */
  picked: string | null;
  now: Date;
}

const COLOR: Partial<Record<JobStatus, StepColor>> = {
  accepted: "accepted",
  on_the_way: "onTheWay",
  arrived: "arrived",
};

const dayPart = (day: string, options: Intl.DateTimeFormatOptions) =>
  dateTimeFormat(DEFAULT_LOCALE, { timeZone: "UTC", ...options }).format(
    new Date(`${day}T00:00:00Z`),
  );
const weekday = (day: string) => dayPart(day, { weekday: "long" });
const jobsText = (count: number) => t("day.jobs", { count });

const isShownIn =
  ({ businessId }: Of) =>
  (one: { businessId: string }) =>
    businessId === null || one.businessId === businessId;

/** Across zones the earliest day is today, as on the rest of the page. */
function todayOf({ schedule, businessId }: Of): string {
  const days = schedule.businesses
    .filter(({ id }) => businessId === null || id === businessId)
    .map(({ today }) => today);
  return days.sort()[0] ?? "";
}

function jobRow(job: ScheduleJob, of: Of, isBefore: boolean): LookRow {
  const { name, timeZone } = rowBusiness(of.schedule, job);
  const isMixed = of.businessId === null && of.schedule.businesses.length > 1;
  const color = COLOR[job.status];
  const title = job.address ? shortAddress(job.address) : job.jobType.name;
  return {
    kind: "job",
    id: job.id,
    job,
    title,
    line: commas([
      job.address ? job.jobType.name : null,
      of.works.get(job.id)?.customer?.name ?? null,
      isMixed ? name : null,
    ]),
    end: {
      top: isBefore ? weekday(job.day) : timeText(job.start, timeZone),
      under: t(`status.${statusWord(job.status)}`),
      ...(color && { underColor: color }),
    },
  };
}

/** Between the end of one job and the next one, while that time is still to come. */
function gapRow(before: ScheduleJob, after: ScheduleJob, of: Of): LookRow[] {
  const end = Date.parse(before.start) + before.minutes * MINUTE_MS;
  const from = Math.max(end, of.now.getTime());
  const to = Date.parse(after.start);
  if (to - from < LEAST_GAP_MS) return [];
  const { timeZone } = rowBusiness(of.schedule, after);
  const clock = (at: number) => timeText(new Date(at).toISOString(), timeZone);
  const text = t("mySchedule.freeFrom", { from: clock(from), to: clock(to) });
  return [{ kind: "gap", id: `gap.${after.id}`, text }];
}

/** The last job to end so far is before the gap: a long one can go over the next. */
function dayRows(jobs: readonly ScheduleJob[], of: Of): LookRow[] {
  const endOf = (job: ScheduleJob) => Date.parse(job.start) + job.minutes * MINUTE_MS;
  return jobs.flatMap((job, index) => {
    const before = jobs.slice(0, index).sort((a, b) => endOf(b) - endOf(a))[0];
    return [...(before ? gapRow(before, job, of) : []), jobRow(job, of, false)];
  });
}

function dayTitle(day: string, today: string): string {
  if (day === today) return t("search.group.today");
  if (day === addDays(today, 1)) return t("search.group.tomorrow");
  return day < addDays(today, DAYS) ? weekday(day) : formatDay(day, DEFAULT_LOCALE);
}

/** "4 jobs this week", under the title. */
export function weekLine(schedule: MySchedule, businessId: string | null): string {
  const jobs = schedule.jobs.filter((job) => businessId === null || job.businessId === businessId);
  return t("mySchedule.thisWeek", { jobs: jobsText(jobs.length) });
}

export function scheduleLook(of: Of): { days: DotDay[]; groups: LookGroup[] } {
  const today = todayOf(of);
  const shown = of.picked ?? today;
  const jobs = of.schedule.jobs.filter(isShownIn(of));
  // One under way since yesterday can be on the schedule itself.
  const before = [...(of.earlier ?? []).filter(isShownIn(of)), ...jobs].filter(
    ({ day }) => day < today,
  );
  const ahead = jobs.filter(({ day }) => day >= today);
  const on = (day: string) =>
    ahead
      .filter((job) => job.day === day)
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const days = Array.from({ length: DAYS }, (_, index): DotDay => {
    const day = addDays(today, index);
    const count = on(day).length;
    return {
      day,
      label: commas([
        weekday(day),
        dayPart(day, { month: "long", day: "numeric" }),
        index === 0 ? t("search.group.today") : null,
        count > 0 ? jobsText(count) : t("mySchedule.noneOn"),
      ]),
      weekday: dayPart(day, { weekday: "short" }),
      date: dayPart(day, { day: "numeric" }),
      isShown: day === shown,
      isToday: index === 0,
      dot: count > 0 ? "accepted" : null,
    };
  });
  // The pressed day has its place also with no jobs.
  const withRows = [...new Set([shown, ...ahead.map(({ day }) => day)])].sort();
  const groups = withRows.map((day): LookGroup => {
    const rows = dayRows(on(day), of);
    return {
      id: day,
      title: dayTitle(day, today),
      color: "accepted",
      ...(rows.length > 0 && { end: jobsText(on(day).length) }),
      rows: rows.length > 0 ? rows : [{ kind: "gap", id: "none", text: t("mySchedule.noneOn") }],
    };
  });
  return {
    days,
    groups: [
      ...(before.length > 0
        ? [
            {
              id: BEFORE,
              title: t("mySchedule.before"),
              color: "late" as const,
              end: jobsText(before.length),
              rows: before.map((job) => jobRow(job, of, true)),
            },
          ]
        : []),
      ...groups,
    ],
  };
}
