// Jobs in the new look, in words (B910, design/v4/servlex-look/22-today-colors-web.webp): the jobs by day, a line
// for each, and the pills over them. The API picks and orders the jobs; this puts each one in its own day.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Jobs on the web)
import {
  type DayRowWords,
  DEFAULT_LOCALE,
  dayMoneyText,
  firstNameOf,
  formatTime,
  type JobStatus,
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  lateNote,
  owedOn,
  paidCents,
  STEP_LOOK,
  type StepColor,
  shortAddress,
  statusWord,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { PickRow } from "./components/TechPick";
import {
  type DateFilter,
  type JobFilters,
  jobTechName,
  jobTitle,
  monthDay,
  originalText,
  type QuickView,
} from "./jobs";
import { heldText, spanSince } from "./table";

export interface ListLook {
  now: Date;
  me: string | null;
  canAssign: boolean;
  /** Nobody else can go: no line says who does. */
  worksAlone: boolean;
  /** The Not paid pill: what can be done there is Mark paid. */
  isUnpaidOnly: boolean;
}

interface Cell {
  color: StepColor;
  words: string;
}

export interface ListRow extends PickRow {
  job: JobsTableRow;
  time: string;
  line?: string;
  step: Cell;
  price: string | null;
  paid: Cell | null;
  /** In place of `paid`: Mark paid. */
  canMarkPaid: boolean;
  /** The same in a phone's window, as the phone app says it (B951). */
  phone: DayRowWords & { mark?: string; lineColor?: StepColor };
}

export interface ListGroup {
  id: string;
  title: string;
  color: StepColor;
  /** "8 jobs"; left out while not known. */
  end?: string;
  rows: ListRow[];
}

const NEEDS_YOU = "needs-you";
const isClosed = ({ status }: JobsTableRow) => status === "done" || status === "canceled";

/** Until the tech is there. */
const CAN_CHANGE: readonly JobStatus[] = ["new", "offered", "accepted", "on_the_way"];

/** The step in words and color, the same in the list and in the calendar (B932). */
export function stepCell(
  job: Pick<JobsTableRow, "status" | "start" | "lateSince">,
  now: Date,
): Cell {
  const late = lateNote(job, now);
  if (late?.kind === "late") {
    return { color: "late", words: t("day.lateBy", { time: spanSince(late.since, now) }) };
  }
  if (job.status === "offered") return { color: "waiting", words: t("jobs.list.waiting") };
  const step = statusWord(job.status);
  // Gray: red is for what still needs somebody.
  const color = step === "canceled" ? "waiting" : STEP_LOOK[step].color;
  return { color, words: t(`status.${step}`) };
}

function paidCell(job: JobsTableRow): Cell | null {
  if (job.waitingEstimateCents !== undefined) {
    return { color: "waiting", words: t("jobs.amount.estimate") };
  }
  if (job.unpaidInvoice) return { color: "accepted", words: t("jobs.list.invoiceSent") };
  if (job.notPaid) return { color: "late", words: t("jobs.list.notPaid") };
  if (job.status !== "done" || !job.paymentMethod) return null;
  return { color: "done", words: t(`jobs.list.paid.${job.paymentMethod}`) };
}

/** What waits to be paid, else what was, else what was told. */
function centsOf(job: JobsTableRow): number | null {
  if (job.waitingEstimateCents !== undefined) return job.waitingEstimateCents;
  const owed = owedOn(job);
  if (owed) return owed.cents;
  if (job.status === "canceled") return null;
  return job.status === "done" ? paidCents(job) : job.quotedPriceCents;
}

function techOf(job: JobsTableRow, { me, worksAlone }: ListLook): PickRow["tech"] {
  const name = jobTechName(job);
  const isMe = job.techId !== null && job.techId === me;
  // Alone, only who did it before is worth a name.
  if (name === null || (worksAlone && isMe)) return null;
  return { name, shownName: isMe ? t("day.ownedByYou") : firstNameOf(job.techName) || name };
}

/** A button stands at the row's end, so what is owed or the time goes in the line. Null with no button. */
function wordsBesideButton(
  { job, time, tech, canGive, canMarkPaid, price }: Omit<ListRow, "phone">,
  work: readonly (string | null)[],
): (DayRowWords & { lineColor?: StepColor }) | null {
  if (canMarkPaid) {
    const owed = owedOn(job)?.cents ?? null;
    const words = owed === null ? price : t("day.owed", { amount: dayMoneyText(owed) });
    return { line: said([...work, words]), lineColor: "late" };
  }
  return canGive && tech === null ? { line: said([time, ...work]) } : null;
}

/** Who and when: the time or the money at the end, over the step or what is not paid yet. */
function phoneWords(
  row: Omit<ListRow, "phone">,
  { me, worksAlone }: ListLook,
  timeZone: string,
): ListRow["phone"] {
  const { job, time, tech } = row;
  const { words: under, color: underColor } = (owedOn(job) !== null && row.paid) || row.step;
  const isMine = !worksAlone && job.techId !== null && job.techId === me;
  const work = [
    job.urgent && !isClosed(job) ? t("day.urgent") : null,
    job.customerName ? job.jobType.name : null,
  ];
  return {
    ...(isMine && { mark: t("day.ownedByYou") }),
    ...(wordsBesideButton(row, work) ?? {
      line: said([
        ...work,
        tech && !isMine ? tech.shownName : placeOf(job),
        // The money stands at the end.
        priced(row) ? time : null,
        originalText(job, timeZone),
      ]),
      end: {
        top: priced(row) ?? time,
        under,
        underColor,
      },
    }),
  };
}

const placeOf = ({ address }: JobsTableRow) => (address ? shortAddress(address) : null);
const priced = ({ job, price }: Pick<ListRow, "job" | "price">) =>
  job.status === "done" ? price : null;

const said = (parts: readonly (string | null)[]) => parts.filter(Boolean).join(", ");

/** `day`: stands where the time does, in a group of many days. */
function listRow(job: JobsTableRow, timeZone: string, look: ListLook, day?: string): ListRow {
  const { customerName, jobType, address } = job;
  const line = [
    // First: the end of a long line is cut.
    job.urgent && !isClosed(job) ? t("jobs.urgent") : null,
    customerName ? jobType.name : null,
    address ? shortAddress(address) : null,
    originalText(job, timeZone),
  ]
    .filter(Boolean)
    .join(", ");
  const cents = centsOf(job);
  const canMarkPaid = look.isUnpaidOnly && owedOn(job) !== null;
  const row = {
    job,
    // The file of an imported job has a day and no time (B856).
    time:
      day ??
      (job.imported
        ? t("jobs.imported.tag")
        : formatTime(job.start, { locale: DEFAULT_LOCALE, timeZone })),
    title: customerName ?? jobTitle(job),
    ...(line && { line }),
    tech: techOf(job, look),
    canGive:
      look.canAssign &&
      CAN_CHANGE.includes(job.status) &&
      !(look.worksAlone && job.techId !== null),
    step: stepCell(job, look.now),
    price: cents === null ? (job.notPaid ? t("jobs.list.noPrice") : null) : dayMoneyText(cents),
    paid: canMarkPaid ? null : paidCell(job),
    canMarkPaid,
  };
  return { ...row, phone: phoneWords(row, look, timeZone) };
}

const byStart = (a: JobsTableRow, b: JobsTableRow) => Date.parse(a.start) - Date.parse(b.start);

/** Today and the days ahead as they come, then the days before, the last one first. */
const byDay = (today: string) => (a: string, b: string) => {
  const isPast = a < today;
  if (isPast !== b < today) return isPast ? 1 : -1;
  return isPast ? b.localeCompare(a) : a.localeCompare(b);
};

function dayTitle(day: string, today: string): string {
  const kind = jobsGroupKind(day, today, false);
  return kind === "today" || kind === "tomorrow" || kind === "yesterday"
    ? t(`jobs.band.${kind}`)
    : jobsDayText(day, today);
}

/**
 * The jobs by day. The API lists what needs the owner first, whatever its day: here only what is left from
 * an earlier day stands there, as today's and later ones are seen in their own day.
 */
export function listGroups(page: JobsTablePage, look: ListLook): ListGroup[] {
  const { timeZone, today, items } = page;
  // Not paid is a list of what is left already, so there each job stands in its day.
  const isLeft = (job: JobsTableRow) =>
    !look.isUnpaidOnly && job.needsYou !== null && job.day < today;
  const left = items.filter(isLeft).toSorted(byStart);
  const days = [...new Set(items.filter((job) => !isLeft(job)).map(({ day }) => day))].toSorted(
    byDay(today),
  );
  // Counted by the API: the jobs that need the owner are one group there, the rest are by day.
  const counted = new Map(page.groups.map(({ day, jobs }) => [day, jobs]));
  const needing = items.filter(({ needsYou }) => needsYou !== null);
  const areAllRead = page.nextCursor === null;
  const knowsNeeding = areAllRead || needing.length === (counted.get(null) ?? 0);
  const endOf = (count: number) => ({ end: t("day.jobs", { count }) });
  const dayEnd = (day: string) => {
    if (areAllRead) return endOf(items.filter((job) => job.day === day && !isLeft(job)).length);
    const rest = counted.get(day);
    if (rest === undefined || !knowsNeeding) return {};
    return endOf(rest + needing.filter((job) => job.day === day && !isLeft(job)).length);
  };
  const row = (job: JobsTableRow) => listRow(job, timeZone, look);
  return [
    ...(left.length === 0
      ? []
      : [
          {
            id: NEEDS_YOU,
            title: t("jobs.band.needsYou"),
            color: "needsTech" as const,
            ...(knowsNeeding && endOf(left.length)),
            rows: left.map((job) => listRow(job, timeZone, look, monthDay(job.start, timeZone))),
          },
        ]),
    ...days.map((day): ListGroup => {
      const jobs = items.filter((job) => job.day === day && !isLeft(job)).toSorted(byStart);
      const [open, closed] = [jobs.filter((job) => !isClosed(job)), jobs.filter(isClosed)];
      return {
        id: day,
        title: dayTitle(day, today),
        color: day < today ? "done" : "accepted",
        ...dayEnd(day),
        rows: [...open, ...closed].map(row),
      };
    }),
  ];
}

/** "25 of 128 jobs, $335 paid, $300 unpaid"; every one is here: "8 jobs, …". */
export function footText(page: JobsTablePage, date: DateFilter | null, hasOlder: boolean): string {
  const { jobs, paidCents: paid, unpaidCents: unpaid } = page.totals;
  return [
    hasOlder ? heldText(page, date) : t("day.jobs", { count: jobs }),
    t("jobs.list.paidTotal", { paid: dayMoneyText(paid) }),
    ...(unpaid > 0 ? [t("jobs.totals.shortUnpaid", { unpaid: dayMoneyText(unpaid) })] : []),
  ].join(", ");
}

const PILLS = ["all", "mine", "todo", "done", "unpaid"] as const;
/** Views with no pill of their own: a link or the Filters panel brings them. */
const OTHER_VIEWS = ["needs_you", "moving", "canceled"] as const satisfies readonly QuickView[];
export type ListPill = (typeof PILLS)[number] | (typeof OTHER_VIEWS)[number];

const isMine = ({ techIds }: JobFilters, me: string | null) =>
  me !== null && techIds.length === 1 && techIds[0] === me;

export function pillOf(filters: JobFilters, me: string | null): ListPill {
  const { view, status } = filters;
  if (status !== null) return status === "open" ? "todo" : status;
  if (view === null || view === "all") return isMine(filters, me) ? "mine" : "all";
  return view;
}

/** `hasMine`: the person does jobs too, and is not the only one who does. */
export function pillsOf(
  filters: JobFilters,
  { me, hasMine }: { me: string | null; hasMine: boolean },
): { value: ListPill; label: string }[] {
  const on = pillOf(filters, me);
  const other = OTHER_VIEWS.find((view) => view === on);
  return [
    ...PILLS.filter((pill) => pill !== "mine" || hasMine || on === "mine").map((value) => ({
      value,
      label: t(`jobs.list.pill.${value}`),
    })),
    ...(other ? [{ value: other, label: t(`jobs.view.${other}`) }] : []),
  ];
}

/** The same in the Filters panel, with the views that have no pill. */
export const filterViews = (): { value: ListPill; label: string }[] => [
  ...(["todo", "done", "unpaid"] as const).map((value) => ({
    value,
    label: t(`jobs.list.pill.${value}`),
  })),
  ...OTHER_VIEWS.map((value) => ({ value, label: t(`jobs.view.${value}`) })),
];

/** What a pill shows; the dates, techs and payments picked in Filters stay. */
export function withPill(filters: JobFilters, pill: ListPill, me: string | null): JobFilters {
  if (pill === pillOf(filters, me)) return filters;
  const rest: JobFilters = {
    ...filters,
    view: "all",
    status: null,
    techIds: pillOf(filters, me) === "mine" ? [] : filters.techIds,
  };
  if (pill === "mine") return { ...rest, techIds: me === null ? [] : [me] };
  if (pill === "todo") return { ...rest, view: null, status: "open" };
  if (pill === "done") return { ...rest, view: null, status: "done" };
  return { ...rest, view: pill };
}

/** True for a filter's chip that repeats the pill that is on. */
export const isSaidByPill = (filters: JobFilters, me: string | null, chipId: string): boolean =>
  chipId === "status" || (pillOf(filters, me) === "mine" && chipId === `tech-${me}`);
