// What the calendar says about each job and tech (design v4 web-calendar): the Day's blocks and
// heads, the Week's cards and the line under the title. `@jovi/ui/web` draws it.
// Spec: agent-os/specs/2026-12-23-1500-web-calendar-v4
import {
  addDays,
  businessClock,
  type Calendar,
  type CalendarJob,
  freeToday,
  jobsDayText,
  jobsGroupKind,
  lateNote,
  offDayText,
  offOn,
  offWithin,
  shortAddress,
  shortNames,
  statusWord,
  type TimeOff,
  type TodayTech,
  techDay,
  worksAlone,
} from "@jovi/shared";
import {
  type CalendarBlock,
  type CalendarCard,
  type CalendarDayColumn,
  type CalendarListDay,
  type CalendarListJob,
  type CalendarMove,
  type CalendarWeekRow,
  calendarBlockMinutes,
  isShortCalendarBlock,
} from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { callTech, headStatus, originalText, spanSince, spanText } from "../jobs";
import { daysOffText, timeText } from "../ui";
import { drawerKind, type PreviewBlock } from "./assign";
import {
  type CalendarView,
  type DayColumn,
  dayColumns,
  dayTitle,
  hourLabel,
  lanes,
  placeBlock,
  shortTime,
  timeLabel,
  weekDays,
} from "./calendar";
import {
  type CalendarLook,
  isWork,
  lookColumns,
  needsTech,
  needWords,
  stepOf,
} from "./calendar-look";
import {
  freeHalfHours,
  type HalfHour,
  halfHoursAhead,
  SLOT_MINUTES,
  type SlotActions,
} from "./slot";

const MINUTE_MS = 60_000;
/** Between 8 AM and 8 PM a time needs no AM or PM. */
const PLAIN_FROM = 8;
const PLAIN_TO = 20;
/** The id of the column and row of jobs with no tech. */
const NO_TECH = "no-tech";
export const EVERYONE = "everyone";

/** What a press does; a job that can't be assigned or moved by this person has no opener. */
export interface JobActions {
  onOpen: (job: CalendarJob) => void;
  opener: (job: CalendarJob) => (() => void) | undefined;
}

type Seen = {
  calendar: Calendar;
  now: Date;
  /** The team's days off (B624); undefined while not known. */
  timeOff?: TimeOff[] | undefined;
  /** The new look (B932). */
  look?: CalendarLook | undefined;
};

const columnsOf = ({ calendar, look }: Seen): DayColumn[] =>
  look ? lookColumns(dayColumns(calendar), look) : dayColumns(calendar);

/** The customer; with no name (or no `customer.view`), the job type. */
export const jobName = (job: Pick<CalendarJob, "customerName" | "jobType">): string =>
  job.customerName ?? job.jobType.name;

/** "Rekey, 2 locks, 5 Hill Dr", without what the title already says or the person may not see. */
const jobLine = (job: CalendarJob): string =>
  [job.customerName ? job.jobType.name : "", job.address].filter((part) => part !== "").join(", ");

/** Its line, after "Originally Dec 27" when it was done early (B627): the end of a line is cut. */
const fullLine = (job: CalendarJob, timeZone: string): string =>
  [originalText(job, timeZone), jobLine(job)].filter(Boolean).join(", ");

const isFinished = ({ status }: CalendarJob) => status === "done" || status === "canceled";
const upperFirst = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const isLate = (job: CalendarJob, now: Date) => lateNote(job, now)?.kind === "late";

/** The status, with the time that matters now: until the start, on the road, or the close. */
function dayStatus(job: CalendarJob, { calendar: { timeZone }, now }: Seen): string {
  const { words } = headStatus(job);
  const start = new Date(job.start);
  if (statusWord(job.status) === "needs_tech") {
    const left = Math.ceil((start.getTime() - now.getTime()) / MINUTE_MS);
    const isToday = businessClock(start, timeZone).day === businessClock(now, timeZone).day;
    return isToday && left > 0 ? t("calendar.job.in", { time: spanText(left) }) : words;
  }
  const note = lateNote(job, now);
  if (note?.kind === "on_the_way") {
    return t("status.on_the_way_for", { time: spanSince(note.since, now) });
  }
  if (note !== null || isShortCalendarBlock(job)) return words;
  const time = timeText(start, timeZone);
  if (job.status === "done") return t("calendar.job.doneAt", { time });
  return job.status === "accepted" ? t("calendar.job.accepted", { time }) : words;
}

/** Accepted is how a job with a tech is, so a block says it only by its look; a tall one has room for its time. */
function blockStatus(job: CalendarJob, seen: Seen): CalendarBlock["status"] {
  if (job.status === "accepted" && lateNote(job, seen.now) === null) {
    if (isShortCalendarBlock(job)) return undefined;
  }
  return { ...headStatus(job), words: dayStatus(job, seen) };
}

/** "40 min late, was 1:30 PM" */
function lateText(job: CalendarJob, { calendar, now }: Seen): string | undefined {
  const note = lateNote(job, now);
  if (note?.kind !== "late") return undefined;
  return t("calendar.job.lateWas", {
    time: spanSince(note.since, now),
    start: timeText(new Date(job.start), calendar.timeZone),
  });
}

/** "Urgent, Offered to 2 techs", while the job is open. */
function noteText(job: CalendarJob): string | undefined {
  if (job.status === "done" || job.status === "canceled") return undefined;
  const parts: string[] = [];
  if (job.urgent) parts.push(t("jobs.urgent"));
  if (job.status === "offered" && job.offeredTo > 0) {
    parts.push(t("calendar.job.offeredTo", { count: job.offeredTo }));
  }
  return parts.length > 0 ? parts.join(", ") : undefined;
}

function moveOf(job: CalendarJob, { opener }: JobActions): CalendarMove | undefined {
  const onSelect = drawerKind(job.status) === "move" ? opener(job) : undefined;
  return onSelect && { name: t("calendar.job.move", { name: jobName(job) }), onSelect };
}

function dayLook(job: CalendarJob): CalendarBlock["look"] {
  if (job.status === "done" || job.status === "canceled") return "closed";
  if (job.status === "accepted") return "taken";
  return job.techId === null ? "open" : "active";
}

/** Assign tech, or Call the one who is late. */
function buttonOf(job: CalendarJob, seen: Seen, { opener }: JobActions): CalendarBlock["button"] {
  if (drawerKind(job.status) === "assign") {
    const onSelect = opener(job);
    return (
      onSelect && {
        label: t("jobs.button.assign"),
        name: t("jobs.button.assignTo", { name: jobName(job) }),
        onSelect,
      }
    );
  }
  if (!job.techPhone || !isLate(job, seen.now)) return undefined;
  const tech = seen.calendar.techs.find((one) => one.id === job.techId);
  return callTech({ name: tech?.name ?? null, phone: job.techPhone }, jobName(job));
}

/** "10:45": the hours beside it say the half of the day; early and late it says so itself. */
function blockTime(job: CalendarJob, timeZone: string): string {
  const { minute } = businessClock(new Date(job.start), timeZone);
  const isPlain = minute >= PLAIN_FROM * 60 && minute < PLAIN_TO * 60;
  return isPlain ? shortTime(minute) : timeText(new Date(job.start), timeZone);
}

/** "10:45, House lockout, 14 Park Row"; urgent first, as the end is cut. */
function stepLine(job: CalendarJob, timeZone: string): string {
  return [
    job.urgent && !isFinished(job) ? t("jobs.urgent") : null,
    blockTime(job, timeZone),
    jobLine(job),
    originalText(job, timeZone),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Nobody else can take a job: an open one is not taken yet (B1017). */
const isAlone = ({ calendar, look }: Pick<Seen, "calendar" | "look">) =>
  look !== undefined && worksAlone(calendar.techs, look.me);

/** The same job in the new look: a solid block, and all there is to do is in its panel. */
function stepBlockOf(job: CalendarJob, seen: Seen, actions: JobActions): CalendarBlock {
  const { timeZone, from } = seen.calendar;
  const step = stepOf(job, seen.now, isAlone(seen));
  const time = timeText(new Date(job.start), timeZone);
  return {
    id: job.id,
    ...placeBlock(job, from, timeZone),
    title: jobName(job),
    line: stepLine(job, timeZone),
    time: blockTime(job, timeZone),
    look: dayLook(job),
    step: job.status === "done" ? { ...step, words: t("calendar.job.doneAt", { time }) } : step,
    onOpen: () => actions.onOpen(job),
  };
}

function blockOf(job: CalendarJob, seen: Seen, actions: JobActions): CalendarBlock {
  const { calendar } = seen;
  if (seen.look) return stepBlockOf(job, seen, actions);
  return {
    id: job.id,
    ...placeBlock(job, calendar.from, calendar.timeZone),
    title: jobName(job),
    line: fullLine(job, calendar.timeZone),
    status: blockStatus(job, seen),
    look: dayLook(job),
    late: lateText(job, seen),
    note: noteText(job),
    button: buttonOf(job, seen, actions),
    move: moveOf(job, actions),
    onOpen: () => actions.onOpen(job),
  };
}

/** The column's blocks, side by side where one would cover another: a short one is as tall as its words. */
function blocksOf(jobs: CalendarJob[], seen: Seen, actions: JobActions) {
  const { from, timeZone } = seen.calendar;
  const blocks = jobs.map((job) => blockOf(job, seen, actions));
  const tall = jobs.map((job, index) => {
    const block = blocks[index];
    if (!block) return job;
    const minutes = calendarBlockMinutes(block);
    if (job.status !== "done") return { ...job, minutes };
    // Drawn from its real start; `placeBlock` would count the taller block back from its close.
    const start = new Date(Date.parse(job.start) - job.minutes * MINUTE_MS).toISOString();
    return { ...job, status: "arrived" as const, start, minutes };
  });
  const placed = lanes(tall, from, timeZone);
  return blocks.map((block) => ({ ...block, lane: placed.get(block.id) ?? { lane: 0, of: 1 } }));
}

/** In the new look a canceled job is not counted, as in the week line. */
const countOf = (jobs: CalendarJob[], { look }: Seen): number =>
  (look ? jobs.filter(isWork) : jobs).length;

/** "2 jobs", "No jobs" */
const jobsText = (count: number): string =>
  count === 0 ? t("calendar.count.none") : t("calendar.count.jobs", { count });

/** Where the tech is now; a job now wins over being off, as on Today. */
function techNowText(tech: TodayTech, { calendar, now }: Seen): string {
  const { timeZone } = calendar;
  const clock = (at: number) => shortTime(businessClock(new Date(at), timeZone).minute);
  if (tech.now) {
    const { job, start } = tech.now;
    // The board has no length; a job of another day is not here.
    const minutes = calendar.jobs.find((one) => one.id === job.id)?.minutes;
    const end = minutes === undefined ? 0 : Date.parse(start) + minutes * MINUTE_MS;
    return end > now.getTime()
      ? t("calendar.tech.busyUntil", { time: clock(end) })
      : t("calendar.tech.busyNow");
  }
  if (!tech.available) return t("calendar.tech.off");
  return tech.freeUntil
    ? t("calendar.tech.freeUntil", { time: clock(Date.parse(tech.freeUntil)) })
    : t("calendar.tech.freeNow");
}

/** The tech's days off in the days shown: "off through Dec 28" in a day, "off Dec 24 to Dec 28" in a week. */
function offText({ techId }: DayColumn, { calendar, timeOff = [] }: Seen): string | null {
  if (techId === null) return null;
  const { from, days } = calendar;
  const off = offWithin(timeOff, techId, { from, to: addDays(from, days - 1) });
  const [first] = off;
  if (!first) return null;
  return days === 1
    ? t("calendar.tech.offThrough", { day: offDayText(first.lastDay) })
    : t("calendar.tech.offDays", { days: off.map(daysOffText).join(", ") });
}

function headLine(column: DayColumn, techsNow: TodayTech[] | undefined, seen: Seen): string {
  const tech = techsNow?.find((one) => one.id === column.techId);
  const jobs = jobsText(countOf(column.jobs, seen));
  const off = tech?.now ? null : offText(column, seen);
  if (off) return `${jobs}, ${off}`;
  return tech ? `${jobs}, ${techNowText(tech, seen)}` : jobs;
}

/** "Free now", "Free from 11:15 AM" and, in a narrow column, "Free 11:15"; null: the board doesn't say. */
function freeWords(column: DayColumn, techsNow: TodayTech[] | undefined, seen: Seen) {
  const tech = techsNow?.find((one) => one.id === column.techId);
  const { from: day, timeZone } = seen.calendar;
  if (!tech) return null;
  const off = tech.now ? null : offText(column, seen);
  const offWords = off ?? (tech.now || tech.available ? null : t("calendar.tech.off"));
  if (offWords) return { line: upperFirst(offWords), short: t("tech.off"), isFree: false };
  const free = freeToday({ jobs: column.jobs, day, timeZone, now: seen.now });
  // The board knows a job the day doesn't show, as one from yesterday.
  if (!free || (free.isNow && tech.now)) {
    const words = t("day.tech.busy");
    return { line: words, short: words, isFree: false };
  }
  if (free.isNow) {
    const words = t("day.tech.freeNow");
    return { line: words, short: words, isFree: true };
  }
  return {
    line: t("day.tech.freeFrom", { time: timeLabel(free.minute) }),
    short: t("day.tech.freeShort", { time: shortTime(free.minute) }),
    isFree: false,
  };
}

/** What the new look says over a column. */
function lookHead(column: DayColumn, techsNow: TodayTech[] | undefined, seen: Seen) {
  const { calendar, look } = seen;
  const free = freeWords(column, techsNow, seen);
  const line = free?.line ?? headLine(column, techsNow, seen);
  const isMe = column.techId !== null && column.techId === look?.me;
  const first =
    column.techId === null || isMe ? null : shortNames(calendar.techs).get(column.techId);
  return {
    line,
    isFree: free?.isFree ?? false,
    short: { name: first || column.name, line: free?.short ?? line },
  };
}

const idOf = ({ techId }: DayColumn) => techId ?? NO_TECH;

/** The column's free half hours: a press starts New job then, with the column's tech. */
const slotsOf = (
  { techId }: DayColumn,
  blocks: CalendarBlock[],
  ahead: HalfHour[],
  slots: SlotActions,
) =>
  slots
    ? freeHalfHours(ahead, blocks).map(({ startMinute, scheduledAt }) => ({
        startMinute,
        minutes: SLOT_MINUTES,
        onPick: () =>
          slots.onPick({
            businessId: slots.businessId,
            scheduledAt,
            techId: slots.canAssign ? techId : null,
          }),
      }))
    : [];

/** Day: Needs a tech, then a column per tech. `techsNow` only for the business's today. */
export function dayView(
  seen: Seen & { techsNow: TodayTech[] | undefined; preview: PreviewBlock | null },
  actions: JobActions,
  slots: SlotActions,
): CalendarDayColumn[] {
  const { calendar, now, preview, techsNow } = seen;
  const ahead = slots ? halfHoursAhead(calendar, now) : [];
  return columnsOf(seen).map((column) => {
    const blocks = blocksOf(column.jobs, seen, actions);
    return {
      id: idOf(column),
      name: column.name,
      ...(seen.look
        ? lookHead(column, techsNow, seen)
        : { line: headLine(column, techsNow, seen) }),
      isPerson: column.techId !== null,
      fullName: column.fullName,
      blocks,
      slots: slotsOf(column, blocks, ahead, slots),
      preview:
        preview && preview.techId === column.techId
          ? { ...preview, line: preview.detail }
          : undefined,
    };
  });
}

function cardOf(job: CalendarJob, seen: Seen, actions: JobActions): CalendarCard {
  const { calendar, now } = seen;
  const look = dayLook(job);
  return {
    id: job.id,
    title: jobName(job),
    time: seen.look
      ? blockTime(job, calendar.timeZone)
      : [timeText(new Date(job.start), calendar.timeZone), originalText(job, calendar.timeZone)]
          .filter((part) => part !== null)
          .join(", "),
    status: headStatus(job),
    look: look === "active" ? "taken" : look,
    late: isLate(job, now) ? t("calendar.job.late") : undefined,
    ...(seen.look
      ? { step: stepOf(job, now, isAlone(seen)), more: stepLine(job, calendar.timeZone) }
      : { move: moveOf(job, actions) }),
    onOpen: () => actions.onOpen(job),
  };
}

/** Week: the same columns as rows, each with its jobs by business day. */
export const weekView = (seen: Seen, actions: JobActions): CalendarWeekRow[] =>
  columnsOf(seen).map((column) => ({
    id: idOf(column),
    name: column.name,
    line: headLine(column, undefined, seen),
    isPerson: column.techId !== null,
    fullName: column.fullName,
    days: weekDays({ ...seen.calendar, jobs: column.jobs }).map(({ jobs }) =>
      jobs.map((job) => cardOf(job, seen, actions)),
    ),
  }));

function listJob(job: CalendarJob, seen: Seen, actions: JobActions): CalendarListJob {
  const { calendar } = seen;
  const tech = calendar.techs.find((one) => one.id === job.techId);
  const { title, look, late, note, button, status, step, onOpen } = blockOf(
    { ...job, address: shortAddress(job.address) },
    seen,
    actions,
  );
  const original = originalText(job, calendar.timeZone);
  return {
    id: job.id,
    time: timeText(new Date(job.start), calendar.timeZone),
    ...{ title, look, late, note, button, step, onOpen },
    about: job.customerName ? job.jobType.name : undefined,
    line: [
      step && job.urgent && !isFinished(job) ? t("jobs.urgent") : null,
      shortAddress(job.address),
      original,
    ]
      .filter(Boolean)
      .join(", "),
    // Accepted is how a job with a tech is, so only another status is said.
    status: job.status === "accepted" ? undefined : status,
    tech: tech && personName(tech.name),
  };
}

function listTitle(day: string, today: string): string {
  const kind = jobsGroupKind(day, today, false);
  if (kind === "today" || kind === "tomorrow" || kind === "yesterday")
    return t(`jobs.band.${kind}`);
  return jobsDayText(day, today);
}

type ListPicks = { techId: string | null; showsDone: boolean; onToggle: () => void };

/** The jobs that started, with the finished ones as one line; with nothing else that day, they all show. */
function startedPart(started: CalendarJob[], count: number, { showsDone, onToggle }: ListPicks) {
  const finished = started.filter(isFinished);
  if (finished.length === 0 || finished.length === count) return { jobs: started, done: undefined };
  return {
    jobs: showsDone ? started : started.filter((job) => !isFinished(job)),
    done: {
      words: t("calendar.done", { count: finished.length }),
      action: t(showsDone ? "calendar.hideDone" : "calendar.showDone"),
      isOpen: showsDone,
      onToggle,
    },
  };
}

/** The Day or the Week as a list, for a phone's window: every job, or one tech's. */
export function listView(seen: Seen, actions: JobActions, picks: ListPicks): CalendarListDay[] {
  const { calendar, now } = seen;
  const { techId } = picks;
  const today = businessClock(now, calendar.timeZone);
  const rows = (jobs: CalendarJob[]) => jobs.map((job) => listJob(job, seen, actions));
  return weekDays(calendar).map(({ day, jobs: all }) => {
    const jobs = all.filter((job) => techId === null || job.techId === techId);
    const hasNow = day === today.day && jobs.length > 0;
    const started = hasNow ? jobs.filter((job) => Date.parse(job.start) <= now.getTime()) : [];
    const { jobs: shown, done } = startedPart(started, jobs.length, picks);
    return {
      id: day,
      title: calendar.days > 1 ? listTitle(day, today.day) : undefined,
      empty: jobs.length === 0 ? jobsText(0) : undefined,
      done,
      started: rows(shown),
      now: hasNow ? timeLabel(today.minute) : undefined,
      ahead: rows(jobs.filter((job) => !started.includes(job))),
    };
  });
}

/** Everyone, then each tech with how many jobs they have in the days shown. */
export const techOptions = ({ jobs, techs }: Calendar): { value: string; label: string }[] => [
  { value: EVERYONE, label: t("calendar.everyone") },
  ...techs.map((tech) => {
    const count = jobs.filter((job) => job.techId === tech.id).length;
    const name = personName(tech.name);
    return { value: tech.id, label: count ? t("calendar.techCount", { name, count }) : name };
  }),
];

/** "5 jobs today. 1 needs a tech, 1 is late."; the Week leaves out late, its cards say it. */
export function countLine(view: CalendarView, seen: Seen): string {
  const { calendar, now, look } = seen;
  const { from, jobs, timeZone } = calendar;
  const today = businessClock(now, timeZone).day;
  const ahead = view === "day" ? "today" : "nextDays";
  const which = from === today ? ahead : "other";
  const all = { jobs: jobsText(countOf(jobs, seen)) };
  // The title over the week line is the seven days, so the picked one is named here.
  const isNamed = look !== undefined && view === "day" && which === "other";
  const count = isNamed
    ? t("calendar.count.onDay", { ...all, day: dayTitle(from) })
    : t(`calendar.count.${which}`, all);
  const isOpen = look
    ? needsTech
    : ({ status }: CalendarJob) => statusWord(status) === "needs_tech";
  const open = jobs.filter(isOpen).length;
  const late = view === "day" ? jobs.filter((job) => isLate(job, now)).length : 0;
  const needs = [
    open > 0 ? needWords(open, calendar.techs, look) : null,
    late > 0 ? t("calendar.count.late", { count: late }) : null,
  ].filter((part) => part !== null);
  return needs.length > 0 ? `${count} ${needs.join(", ")}.` : count;
}

/** As the columns of the Day: "You" is the last one. */
const ownLast = <Line extends { techId: string | null }>(lines: Line[], look: Seen["look"]) => {
  const isOwn = ({ techId }: Line) => look !== undefined && techId !== null && techId === look.me;
  return [...lines.filter((line) => !isOwn(line)), ...lines.filter(isOwn)];
};

/** The day's techs as lines of hours, for a phone's window; null when there is nothing to compare. */
export function dayBoard({ calendar, now, timeOff = [], look }: Seen, picked: string) {
  const { from: day, techs } = calendar;
  const board = calendar.days === 1 ? techDay(calendar, day, now) : null;
  if (!board) return null;
  const names = shortNames(techs);
  const alone = isAlone({ calendar, look });
  const nobody = t(alone ? "day.tile.notTaken" : "calendar.noTech");
  const barOf = (bar: (typeof board.lines)[number]["bars"][number]) => {
    const job = look && calendar.jobs.find(({ id }) => id === bar.id);
    return job ? { ...bar, step: stepOf(job, now, alone) } : bar;
  };
  return {
    hours: board.hours.map(({ hour, at }) => ({ text: hourLabel(hour), at })),
    now: board.now,
    lines: ownLast(board.lines, look).map(({ techId, bars, jobs }) => {
      const tech = techs.find((one) => one.id === techId);
      const isOff = techId !== null && offOn(timeOff, techId, day) !== null;
      const isMe = look !== undefined && techId !== null && techId === look.me;
      const known = isMe ? t("day.you") : personName(tech?.name ?? null);
      const full = techId === null ? nobody : known;
      return {
        techId,
        name: techId === null || isMe ? full : names.get(techId) || full,
        isPicked: techId !== null && techId === picked,
        isOff,
        bars: bars.map(barOf),
        label: [full, jobsText(jobs), isOff ? t("calendar.tech.off") : null]
          .filter(Boolean)
          .join(", "),
      };
    }),
  };
}
