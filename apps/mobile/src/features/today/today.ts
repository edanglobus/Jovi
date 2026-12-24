// Which parts Today has, in order, and the line under its title (B352). Display only: the API decides
// what each part holds. Spec: agent-os/specs/2026-12-24-0040-phone-today-v4
import {
  type Board,
  type BusinessActions,
  businessClock,
  DEFAULT_LOCALE,
  formatDay,
  type MySchedule,
} from "@jovi/shared";
import { t } from "../../i18n";
import { moneyText, seesAll } from "../job-words";

export type TodayPart =
  | { kind: "offers" | "nextJob" | "laterOwn" | "waiting" | "schedule" }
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
    kind: "offers" | "nextJob" | "laterOwn" | "waiting" | "schedule",
  ) => (shows ? [{ kind }] : []);
  return [
    ...only(accepts, "offers"),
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
    return count === 0
      ? t("today.openDay", { day: dayText(board.day) })
      : t("today.booked", { count, amount: moneyText(bookedCents) });
  }
  if (boards.length > 0 || !schedule) return day;
  // Each business's own today, from the clock: a saved schedule can be from yesterday.
  const todays = new Map(
    schedule.businesses.map((business) => [business.id, businessClock(now, business.timeZone).day]),
  );
  const count = schedule.jobs.filter((job) => job.day === todays.get(job.businessId)).length;
  return count === 0 ? t("today.noJobs", { day }) : t("today.jobs", { day, count });
}
