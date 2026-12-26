// The tech's "My schedule" (F11, B138). The API picks the jobs and the days by each business
// time zone; this groups them, labels them and shows times in that zone, never the phone's.
// Spec: agent-os/specs/2026-12-15-0025-my-schedule, agent-os/specs/2026-12-15-0118-my-jobs (B88)
import {
  activeJobStatuses,
  addDays,
  businessClock,
  businessTimeToUtc,
  DEFAULT_LOCALE,
  JOB_REMINDER_MINUTES,
  type JobListItem,
  type JobSearch,
  type MySchedule,
  type NotificationSetting,
  type ScheduleJob,
  type StatusDot,
  statusDot,
  statusWord,
} from "@jovi/shared";
import { t } from "../../i18n";

type Business = MySchedule["businesses"][number];

/** Today shows the "My schedule" row to someone who works jobs in any business. */
export const hasScheduleRow = (businesses: Record<string, readonly string[]>): boolean =>
  Object.values(businesses).some((actions) => actions.includes("job.update_status"));

/** The row on Today, and how many jobs are still open from before today (B352). */
export const myScheduleRow = (earlier: readonly ScheduleJob[] | undefined) => ({
  title: t("mySchedule.open"),
  line: earlier?.length ? t("mySchedule.stillOpen", { count: earlier.length }) : null,
  href: "/my-schedule" as const,
});

const businessOf = (schedule: MySchedule, id: string): Business | undefined =>
  schedule.businesses.find((business) => business.id === id);

/** The business's name and zone for a row; the API lists every business its jobs come from. */
export const rowBusiness = (schedule: MySchedule, job: ScheduleJob) => {
  const business = businessOf(schedule, job.businessId);
  return { name: business?.name ?? "", timeZone: business?.timeZone ?? "UTC" };
};

/** "Thu, Dec 11" for a `yyyy-mm-dd` day. */
const dayName = (day: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));

/** "Today · Thu, Dec 11", "Tomorrow · Fri, Dec 12", else "Sat, Dec 13". */
function dayTitle(day: string, today: string | undefined): string {
  const date = dayName(day);
  if (day === today) return t("mySchedule.today", { date });
  if (today && day === addDays(today, 1)) return t("mySchedule.tomorrow", { date });
  return date;
}

export interface AgendaGroup {
  title: string;
  jobs: ScheduleJob[];
}

/**
 * Jobs grouped by day, each day in the API's order (by start); `businessId` null = all businesses.
 * Keyed by date, not title, so one date never splits across zones. Titles use one today: the
 * earliest of the businesses shown. `earlier` are still-open jobs from before today (B88);
 * undefined while not read or when the read failed, so the week shows as before.
 */
export function agendaGroups(
  schedule: MySchedule,
  businessId: string | null,
  earlier?: readonly ScheduleJob[],
): AgendaGroup[] {
  const shown = schedule.businesses.filter((b) => businessId === null || b.id === businessId);
  const today = shown.map((b) => b.today).sort()[0];
  const groups = new Map<string, AgendaGroup>();
  for (const job of [...(earlier ?? []), ...schedule.jobs]) {
    if (businessId !== null && job.businessId !== businessId) continue;
    const group = groups.get(job.day);
    if (group) group.jobs.push(job);
    else groups.set(job.day, { title: dayTitle(job.day, today), jobs: [job] });
  }
  // Days in date order: across zones a later date can start first.
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, group]) => group);
}

/** Where a row opens: the job screen for that job and its business (F17). */
export const rowOpen = (job: ScheduleJob): { businessId: string; jobId: string } => ({
  businessId: job.businessId,
  jobId: job.id,
});

/** Most earlier jobs read: one search page (more is out of scope). */
const EARLIER_LIMIT = 100;

/**
 * The search for my still-open jobs that started before today: before the latest business
 * midnight, so no business's yesterday is cut off (earlierJobs drops each business's today
 * rows) and later days (already on the agenda) don't fill the page. Only my own
 * (ADR 0010): an owner who also works jobs sees everyone's. null with no business to ask about.
 */
export function earlierJobsSearch(
  userId: string,
  businesses: readonly Pick<Business, "timeZone" | "today">[],
): JobSearch | null {
  const midnights = businesses.map((b) => businessTimeToUtc(b.today, 0, b.timeZone).getTime());
  if (midnights.length === 0) return null;
  return {
    statuses: [...activeJobStatuses],
    techIds: [userId],
    to: new Date(Math.max(...midnights)).toISOString(),
    limit: EARLIER_LIMIT,
  };
}

const isActive = (status: JobListItem["status"]): status is ScheduleJob["status"] =>
  (activeJobStatuses as readonly string[]).includes(status);

/**
 * Search rows as agenda rows: my open jobs, of a business on My schedule, that started before
 * that business's today and are not already on the agenda, earliest start first as on agenda
 * days (the search sends newest first). No scheduled time, so no reminder.
 */
export function earlierJobs(
  schedule: MySchedule,
  rows: readonly JobListItem[],
  userId: string,
): ScheduleJob[] {
  const onAgenda = new Set(schedule.jobs.map((job) => job.id));
  const kept = rows.flatMap((row): ScheduleJob[] => {
    const business = businessOf(schedule, row.businessId);
    const status = row.status;
    if (!business || row.techId !== userId || !isActive(status) || onAgenda.has(row.id)) return [];
    const day = businessClock(new Date(row.start), business.timeZone).day;
    if (day >= business.today) return [];
    return [
      {
        id: row.id,
        businessId: row.businessId,
        status,
        urgent: row.urgent,
        jobType: row.jobType,
        address: row.address ?? "",
        start: row.start,
        scheduledAt: null,
        // The search has no length; the agenda does not show it.
        minutes: 0,
        day,
      },
    ];
  });
  return kept.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

const clock = (iso: string, timeZone: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone, hour: "numeric", minute: "2-digit" }).format(
    new Date(iso),
  );

/** "2:00 PM" in the job's business zone. */
export const timeLabel = (job: ScheduleJob, timeZone: string): string => clock(job.start, timeZone);

/** The Badge of a job: its status word and dot (B481). */
export const statusPill = (status: ScheduleJob["status"]): StatusDot & { label: string } => ({
  ...statusDot(status),
  label: t(`status.${statusWord(status)}`),
});

/**
 * "Reminder at 1:30 PM" for an accepted job with a scheduled time, unless the tech turned
 * job_reminder off in that business. Settings not read yet count as on (the default); refused ones (null)
 * mean no reminder comes from there (B584).
 */
export function reminderLine(
  job: ScheduleJob,
  timeZone: string,
  settings: ReadonlyMap<string, readonly NotificationSetting[] | null>,
): string | null {
  if (job.status !== "accepted" || job.scheduledAt === null) return null;
  const held = settings.get(job.businessId);
  if (held === null) return null;
  const reminder = held?.find((s) => s.category === "job_reminder");
  if (reminder && !reminder.enabled) return null;
  const at = new Date(Date.parse(job.scheduledAt) - JOB_REMINDER_MINUTES * 60_000).toISOString();
  return t("mySchedule.reminder", { time: clock(at, timeZone) });
}

export interface BusinessChip {
  /** null = All businesses. */
  id: string | null;
  label: string;
}

/** "All businesses · N" and one chip per business, only with two or more businesses. */
export function businessChips(schedule: MySchedule): BusinessChip[] {
  if (schedule.businesses.length < 2) return [];
  return [
    { id: null, label: t("mySchedule.allBusinesses", { count: schedule.businesses.length }) },
    ...schedule.businesses.map((business) => ({ id: business.id, label: business.name })),
  ];
}

/** "2 businesses · a reminder 30 min before each scheduled job". */
export const subtitle = (businesses: number): string =>
  t("mySchedule.subtitle", { count: businesses, minutes: JOB_REMINDER_MINUTES });

/** How often My schedule asks again while it shows (spec: 15 s, as the calendar). */
export const SCHEDULE_REFRESH_MS = 15_000;

/** Ask again only while My schedule is on screen and the app is in front. */
export const refreshEvery = (view: { appActive: boolean; focused: boolean }): number | false =>
  view.appActive && view.focused ? SCHEDULE_REFRESH_MS : false;

/** The earlier jobs query: read with the agenda, and gone from memory with the screen. */
export const earlierQueryTiming = (view: { appActive: boolean; focused: boolean }) => ({
  refetchInterval: refreshEvery(view),
  staleTime: 0,
  gcTime: 0,
});

export type ScheduleState = "loading" | "offline" | "failed" | "ready";

/**
 * A failed reload keeps the last read. Offline keeps it too, with the offline note on top
 * (shape.md), so a read once shows "offline" over the last read, not "ready".
 * offline comes from the auth feature's isOffline.
 */
export function scheduleState(query: {
  isPending: boolean;
  hasData: boolean;
  offline: boolean;
}): ScheduleState {
  if (query.offline && !query.isPending) return "offline";
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return "failed";
}

export interface ScheduleView {
  /** The full-screen card, in place of the agenda. */
  card: "loading" | "offline" | "failed" | "empty" | null;
  /** The offline note above the last read. */
  offlineNote: boolean;
  chips: boolean;
  agenda: boolean;
}

/**
 * What My schedule shows. Chips stay whenever there are any, also over "No jobs scheduled",
 * so a tech who picks a business with no jobs can pick another.
 */
export function scheduleView(view: {
  state: ScheduleState;
  hasData: boolean;
  groups: number;
  chips: number;
}): ScheduleView {
  if (!view.hasData) {
    const card = view.state === "ready" ? "failed" : view.state;
    return { card, offlineNote: false, chips: false, agenda: false };
  }
  return {
    card: view.groups === 0 ? "empty" : null,
    offlineNote: view.state === "offline",
    chips: view.chips > 0,
    agenda: view.groups > 0,
  };
}
