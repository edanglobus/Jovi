// Today in words (B346, design v4 web-today): the greeting, the day line, Needs you, Your techs and
// the schedule. The API picks and orders every row; this only says it.
// Specs: agent-os/specs/2026-12-22-2001-web-today-v4, 2026-12-26-1930-today-shows-waiting-jobs
import {
  type Board,
  type BoardJob,
  businessClock,
  type Calendar,
  type Cents,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDay,
  formatMoney,
  formatTime,
  mayDoNow,
  shiftDay,
  type TodayItem,
  type TodayTech,
  weekdayName,
} from "@jovi/shared";
import type { StatStripItem } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import type { SideJobs } from "../calendar";
import { offThroughText } from "../ui";

const DOT = " · ";
const NOON = 12 * 60;
const EVENING = 17 * 60;

export const joined = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(DOT);
export const money = (cents: number) => formatMoney(cents as Cents);
export const dayOf = (at: string, timeZone: string) => businessClock(new Date(at), timeZone).day;
export const timeOf = (at: string, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });

/** By the business's clock, not the browser's. */
function partOfDay(now: Date, timeZone: string): string {
  const { minute } = businessClock(now, timeZone);
  if (minute < NOON) return t("dashboard.greeting.morning");
  return t(minute < EVENING ? "dashboard.greeting.afternoon" : "dashboard.greeting.evening");
}

/** "Good morning, Avi"; with no name (none given, or not read yet) "Good morning" (B483). */
export function greeting(now: Date, timeZone: string, name?: string | null): string {
  const words = partOfDay(now, timeZone);
  const first = firstNameOf(name);
  return first ? t("dashboard.greeting.withName", { greeting: words, name: first }) : words;
}

/**
 * "Tuesday, December 22. Here is your day.": the board's own day, never the browser's. `settingUp`:
 * a new owner with the Get started card (B330).
 */
export const subtitle = (board: Board, settingUp = false): string =>
  t(settingUp ? "dashboard.subtitleSetUp" : "dashboard.subtitle", {
    day: new Intl.DateTimeFormat(DEFAULT_LOCALE, {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${board.day}T00:00:00Z`)),
  });

const settleUpLine = (board: Board): string =>
  board.settleUpOn === board.day
    ? t("dashboard.stat.settleUpToday")
    : t("dashboard.stat.settleUpOn", {
        day: weekdayName(new Date(`${board.settleUpOn}T00:00:00Z`).getUTCDay(), DEFAULT_LOCALE),
      });

/** The day in one line. Techs owe you only when the API says it (null: not theirs to see). */
export function dayStats(board: Board): StatStripItem[] {
  const { jobs, done, inProgress, bookedCents, techsOweCents } = board.totals;
  // Collected counts jobs done today, also one that started yesterday (`totals` leaves it out).
  const doneToday = board.closed.filter((job) => job.status === "done").length;
  const stats: StatStripItem[] = [
    {
      label: t("dashboard.stat.jobs"),
      value: String(jobs),
      line: t("dashboard.stat.jobsLine", { done, inProgress }),
    },
    {
      label: t("dashboard.stat.booked"),
      value: money(bookedCents),
      line: t("dashboard.stat.fromJobs", { count: jobs }),
    },
    {
      label: t("dashboard.stat.collected"),
      value: money(board.revenueCents),
      line: t("dashboard.stat.fromJobs", { count: doneToday }),
    },
  ];
  if (techsOweCents === null) return stats;
  return [
    ...stats,
    {
      label: t("dashboard.stat.techsOwe"),
      value: money(techsOweCents),
      line: settleUpLine(board),
    },
  ];
}

export const typeAndNumber = (job: Pick<BoardJob, "number" | "jobType">): string =>
  t("dashboard.jobTitle", { type: job.jobType.name, number: job.number });

/** "Kevin Brooks · Car key"; with no name, the job type and number. */
const jobTitle = (job: BoardJob): string =>
  job.customerName ? joined([job.customerName, job.jobType.name]) : typeAndNumber(job);

export interface NeedText {
  title: string;
  line: string;
}

const sinceText = (day: string, board: Board): string =>
  day === shiftDay(board.day, "day", -1)
    ? t("dashboard.needsYou.fromYesterday")
    : t("dashboard.needsYou.fromDay", { day: formatDay(day, DEFAULT_LOCALE) });

function balanceText(item: Extract<TodayItem, { reason: "balance" }>, board: Board): NeedText {
  const words = { name: personName(item.techName), amount: money(Math.abs(item.balanceCents)) };
  const count = item.jobs;
  return {
    title: t(
      item.balanceCents < 0 ? "dashboard.needsYou.techOwes" : "dashboard.needsYou.youOwe",
      words,
    ),
    line: item.settledAt
      ? t("dashboard.needsYou.jobsSince", {
          count,
          day: formatDay(dayOf(item.settledAt, board.timeZone), DEFAULT_LOCALE),
        })
      : t("dashboard.needsYou.jobs", { count }),
  };
}

/** What waits beside the day's jobs: a late job and one with no tech stand at their step instead. */
export type NeedItem = Exclude<TodayItem, { reason: "late" | "no_tech" }>;
export const needItems = ({ needsYou }: Board): NeedItem[] =>
  needsYou.filter((item) => item.reason !== "late" && item.reason !== "no_tech");

/** A Needs you row's title and line, by its reason. */
export function needText(item: NeedItem, board: Board): NeedText {
  switch (item.reason) {
    case "not_closed":
      return {
        title: t("dashboard.needsYou.notClosed", { count: item.jobs }),
        line: joined([sinceText(item.sinceDay, board), item.techName]),
      };
    case "question":
      return {
        title: t("dashboard.needsYou.question", { name: personName(item.techName) }),
        line: jobTitle(item.job),
      };
    case "balance":
      return balanceText(item, board);
  }
}

/** The row of invoices that wait to be paid: the API sends it beside its own rows. */
export const unpaidText = ({ invoices, totalCents }: NonNullable<Board["unpaid"]>): NeedText => ({
  title: t("dashboard.needsYou.unpaid", { count: invoices }),
  // Jobs closed with no price yet (B933): "$0.00" would say nothing.
  line: totalCents
    ? joined([money(totalCents), t("dashboard.needsYou.unpaidLine")])
    : t("dashboard.needsYou.unpaidNoPrice"),
});

/** Who looks at Today, for the rows they may do now. Display only. */
export interface NowRights {
  actions: readonly string[];
  userId: string | null;
}

/** A row's Do it now: what its dialog says and sends. */
export interface NowJob {
  id: string;
  title: string;
  techId: string;
  /** Null for the person's own job: nobody else is told. */
  tech: string | null;
  /** "Tue, Dec 29, 3:00 PM". */
  planned: string;
}

export function nowJob(
  job: Pick<BoardJob, "id" | "status" | "techId" | "techName">,
  start: string,
  { title, timeZone, rights }: { title: string; timeZone: string; rights: NowRights },
): NowJob | null {
  if (job.techId === null || !mayDoNow(job, rights.actions, rights.userId)) return null;
  const day = formatDay(dayOf(start, timeZone), DEFAULT_LOCALE);
  return {
    id: job.id,
    title,
    techId: job.techId,
    tech: job.techId === rights.userId ? null : personName(job.techName),
    planned: t("dashboard.doNow.planned", { day, time: timeOf(start, timeZone) }),
  };
}

/** Taken jobs planned for after today (B763), and how many more there are. */
export function comingUpCard({ comingUp, day, timeZone }: Board, rights: NowRights) {
  const whenOf = (at: string) => {
    const on = dayOf(at, timeZone);
    const isTomorrow = on === shiftDay(day, "day", 1);
    return [
      isTomorrow ? t("dashboard.comingUp.tomorrow") : formatDay(on, DEFAULT_LOCALE),
      timeOf(at, timeZone),
    ];
  };
  return {
    rows: comingUp.jobs.map((job) => ({
      id: job.id,
      title: jobTitle(job),
      line: joined([
        ...(job.scheduledAt ? whenOf(job.scheduledAt) : []),
        job.techId ? personName(job.techName) : null,
      ]),
      now: job.scheduledAt
        ? nowJob(job, job.scheduledAt, { title: jobTitle(job), timeZone, rights })
        : null,
    })),
    more: comingUp.count - comingUp.jobs.length,
  };
}

/** The business day the calendar has this job on: its time, else when it was made. */
export const jobDay = (job: BoardJob, timeZone: string): string =>
  dayOf(job.scheduledAt ?? job.since, timeZone);

/** How many jobs a tech still has today beside the one they are at. Null: none, or the day isn't read. */
export function moreToday(tech: TodayTech, calendar: Calendar | null): string | null {
  const count = (calendar?.jobs ?? []).filter(
    (job) => job.techId === tech.id && job.status === "accepted" && job.id !== tech.now?.job.id,
  ).length;
  return count > 0 ? t("dashboard.techs.moreToday", { count }) : null;
}

/** Where a tech is, or until when they are free. A job now wins over being off. */
export function techLine(tech: TodayTech, timeZone: string): string {
  if (tech.now) {
    const { job } = tech.now;
    const place = job.customerName
      ? t("dashboard.techs.place", { customer: job.customerName, type: job.jobType.name })
      : typeAndNumber(job);
    if (job.status === "arrived") return t("dashboard.techs.at", { place });
    return t(job.status === "on_the_way" ? "dashboard.techs.onTheWay" : "dashboard.techs.dueAt", {
      place,
    });
  }
  if (tech.offUntil) return offThroughText(tech.offUntil);
  if (!tech.available) return t("dashboard.techs.off");
  return tech.freeUntil
    ? t("dashboard.techs.freeUntil", { time: timeOf(tech.freeUntil, timeZone) })
    : t("dashboard.techs.freeNow");
}

/** Every job Today has a row for, so a press can open it beside the page (B623). */
export function openableJobs(board: Board, calendar: Calendar | null): SideJobs {
  const onBoard = [
    ...board.openNow,
    ...board.today,
    ...board.closed,
    ...board.comingUp.jobs,
    ...board.needsYou.flatMap((item) => (item.reason === "balance" ? [] : [item.job])),
  ];
  const known = new Set(onBoard.map((job) => job.id));
  // Second: the calendar has no job number, and a job is found best by it.
  const others = (calendar?.jobs ?? []).filter((job) => !known.has(job.id));
  return { timeZone: board.timeZone, jobs: [...onBoard, ...others] };
}
