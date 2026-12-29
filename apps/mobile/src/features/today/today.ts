// Which parts Today has, in order, and the line under its title (B352). Display only: the API decides
// what each part holds. Spec: agent-os/specs/2026-12-24-0040-phone-today-v4
import {
  type Board,
  type BusinessActions,
  businessClock,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDay,
  type MySchedule,
} from "@jovi/shared";
import { t } from "../../i18n";
import { seesAll } from "../job-routes";
import { commas, dayText as dayOfJob, moneyText, timeText } from "../job-words";

export type TodayPart =
  | { kind: "offers" | "thanks" | "nextJob" | "laterOwn" | "waiting" | "schedule" }
  | { kind: "getStarted" | "board"; businessId: string };

/** `hasNextJob`: someone with a board sees the next job only when there is one. */
export function todayParts(
  businesses: BusinessActions,
  { hasNextJob }: { hasNextJob: boolean },
): TodayPart[] {
  const all = Object.entries(businesses);
  const boards = all
    .filter(([, actions]) => seesAll(actions))
    .map(([id]) => id)
    .sort();
  const accepts = all.some(([, actions]) => actions.includes("job.accept"));
  const works = all.filter(([, actions]) => actions.includes("job.update_status"));
  const perBoard = (kind: "getStarted" | "board"): TodayPart[] =>
    boards.map((businessId) => ({ kind, businessId }));
  const only = (
    shows: boolean,
    kind: "offers" | "thanks" | "nextJob" | "laterOwn" | "waiting" | "schedule",
  ) => (shows ? [{ kind }] : []);
  return [
    ...only(accepts, "offers"),
    // Under the offers: those can't wait.
    ...only(works.length > 0, "thanks"),
    ...perBoard("getStarted"),
    ...only(works.length > 0 && (boards.length === 0 || hasNextJob), "nextJob"),
    ...perBoard("board"),
    // Jobs of a business with a board are on that board.
    ...only(
      works.some(([, actions]) => !seesAll(actions)),
      "laterOwn",
    ),
    ...only(accepts, "waiting"),
    ...only(works.length > 0, "schedule"),
  ];
}

const dayText = (day: string) => formatDay(day, DEFAULT_LOCALE);

/** Each business's own today, from the clock: a saved schedule can be from yesterday. */
function jobsToday(
  schedule: MySchedule,
  now: Date,
  isCounted: (businessId: string) => boolean = () => true,
): number {
  const todays = new Map(
    schedule.businesses.map((business) => [business.id, businessClock(now, business.timeZone).day]),
  );
  return schedule.jobs.filter(
    (job) => job.day === todays.get(job.businessId) && isCounted(job.businessId),
  ).length;
}

/**
 * The day's jobs for the street behind the title (B676): still to do, and done or canceled. Null while
 * they are not known or a read failed: the mascot never stands beside an error.
 */
export function streetJobs({
  now,
  businesses,
  boards,
  schedule,
  hasProblem,
}: {
  now: Date;
  businesses: BusinessActions;
  /** One per business with a board; undefined until read. */
  boards: readonly (Board | undefined)[];
  schedule: MySchedule | undefined;
  hasProblem: boolean;
}): { toDo: number; closed: number } | null {
  if (hasProblem) return null;
  const hasBoard = (businessId: string) => seesAll(businesses[businessId] ?? []);
  const worksWithoutBoard = Object.entries(businesses).some(
    ([id, actions]) => !hasBoard(id) && actions.includes("job.update_status"),
  );
  if (!schedule && (worksWithoutBoard || boards.length === 0)) return null;
  // Jobs of a business with a board are on that board. My schedule has no closed jobs, so the mascot
  // of a tech with no board stays awake.
  const mine = schedule ? jobsToday(schedule, now, (id) => !hasBoard(id)) : 0;
  const read = boards.filter((board) => board !== undefined);
  if (read.length < boards.length) return null;
  const sum = (count: (board: Board) => number) =>
    read.reduce((total, board) => total + count(board), 0);
  return {
    toDo: mine + sum(({ openNow, today }) => openNow.length + today.length),
    closed: sum(({ closed }) => closed.length),
  };
}

/** From this hour on, by the phone's clock. */
const HELLOS = [
  { from: 22, word: "night" },
  { from: 17, word: "evening" },
  { from: 12, word: "afternoon" },
  { from: 5, word: "morning" },
] as const;

/** "Morning, Sam" (B864). Without a name, or before it is read, only "Morning". */
export function todayTitle({ hour, name }: { hour: number; name: string | null | undefined }) {
  const word = HELLOS.find(({ from }) => hour >= from)?.word ?? "night";
  const hello = t(`today.hello.${word}`);
  const first = firstNameOf(name);
  return first ? t("today.helloName", { hello, name: first }) : hello;
}

/** What waits for the owner most: the jobs nobody has, and the first of them. */
function withNeedTech(line: string, board: Board): string {
  const { needsYou, needsYouCount, timeZone, day } = board;
  // Not every row came, so a count of them would be too low.
  if (needsYouCount > needsYou.length) return line;
  const jobs = needsYou.flatMap((item) => (item.reason === "no_tech" ? [item.job] : []));
  const [job] = jobs;
  if (!job) return line;
  const at = job.scheduledAt;
  const isToday = at !== null && businessClock(new Date(at), timeZone).day === day;
  const first = commas([
    job.customerName ?? job.jobType.name,
    at === null || isToday ? null : dayOfJob(at, timeZone),
    at === null ? null : timeText(at, timeZone),
  ]);
  return t("today.needTech", { line, count: jobs.length, first });
}

/** One board: its day in numbers. No board: how many jobs of mine today. Else only the date. */
export function todayLine({
  now,
  timeZone,
  boards,
  schedule,
}: {
  now: Date;
  /** The phone's. */
  timeZone: string;
  /** One per business with a board; undefined until read. */
  boards: readonly (Board | undefined)[];
  /** Undefined until read. */
  schedule: MySchedule | undefined;
}): string {
  const day = dayText(businessClock(now, timeZone).day);
  const [board] = boards;
  if (board && boards.length === 1) {
    const { jobs: count, bookedCents } = board.totals;
    const line =
      count === 0
        ? t("today.openDay", { day: dayText(board.day) })
        : t("today.booked", { count, amount: moneyText(bookedCents) });
    return withNeedTech(line, board);
  }
  if (boards.length > 0 || !schedule) return day;
  const count = jobsToday(schedule, now);
  return count === 0 ? t("today.noJobs", { day }) : t("today.jobs", { day, count });
}

/**
 * What a tech with nothing left today earned; undefined while that is read. Null: something is still to do (an offer that waits, or
 * offers not read yet, count too), or what they earned is not known.
 */
export function quietEarned<Earned>(has: {
  earned: Earned | null | undefined;
  day: { isQuiet: boolean } | undefined;
  /** How many wait; undefined until read. */
  offers: number | undefined;
}): Earned | null | undefined {
  return has.offers === 0 && has.day?.isQuiet ? has.earned : null;
}

/** What a part of Today says of its own read. */
type PartRead = { problem: unknown; refetch: () => void };

/**
 * Which parts show, and the one note in the place of two or more that can't load (B821): its Try again
 * asks them all. One part that can't load says it in its own place, so then `note` is null.
 */
export function shownParts<
  Offers extends PartRead,
  Read extends { state: "loading" | "offline" | "failed" | "ready"; refetch: () => void },
>(parts: { offers: Offers; tech: PartRead; boards: readonly Read[]; isOffline: boolean }) {
  const { offers, tech, boards, isOffline } = parts;
  const hasFailed = ({ state }: Read) => state === "failed" || state === "offline";
  const failed = [
    ...[offers, tech].filter(({ problem }) => problem !== null),
    ...boards.filter(hasFailed),
  ];
  const all = { hasProblem: failed.length > 0, note: null, offers, boards, hasNextJobRead: true };
  if (failed.length < 2) return all;
  const askAgain = () => {
    for (const { refetch } of failed) refetch();
  };
  return {
    ...all,
    note: {
      text: t(isOffline ? "board.offline" : "today.partsFailed"),
      retry: { label: t("board.retry"), onPress: askAgain },
    },
    offers: { ...offers, problem: null },
    boards: boards.filter((read) => !hasFailed(read)),
    hasNextJobRead: tech.problem === null,
  };
}
