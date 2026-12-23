// The Jobs tab in the new look (B505): its chips, what it asks, its groups, and what each row says
// and can do. The API picks, orders and counts; this only says it.
// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4
import {
  type BusinessActions,
  callUrl,
  formatTime,
  type JobListItem,
  type JobStatus,
  type JobsGroupKind,
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  jobsGroupRows,
  lateNote,
  minutesSince,
  spanOf,
  statusWord,
} from "@jovi/shared";
import type { FilterChip, ListRowTone } from "@jovi/ui";
import { personName, type TextKey, t } from "../../i18n";
import { whoTakesItRoute } from "../who-takes-it";
import {
  filtersChip,
  type JobsListState,
  jobRowRoute,
  jobsLine,
  jobsQuery,
  type Me,
  moneyText,
  noPicks,
  pickChips,
  type SearchContext,
  type SearchPicks,
  type StateWords,
  seesAll,
  stateCard,
  statusLabel,
} from "./search";

const LOCALE = "en-US";

/** What narrows the list. The Canceled chip is the sheet's own Canceled, so it is in `picks`. */
export interface TabFilters {
  quick: "needs_you" | "in_progress" | null;
  picks: SearchPicks;
  q: string;
}

export const noFilters = (): TabFilters => ({ quick: null, picks: noPicks(), q: "" });

const isNarrowed = ({ quick, picks, q }: TabFilters) =>
  quick !== null || q.trim() !== "" || Object.values(picks).some((pick) => pick !== null);

/** All, Needs you, In progress and Canceled are one choice; any other chip opens the filter sheet. */
const QUICK_CHIPS = ["all", "needs_you", "in_progress", "canceled"];
export const isQuickChip = (id: string) => QUICK_CHIPS.includes(id);

export function pressChip(id: string, filters: TabFilters): TabFilters {
  return {
    ...filters,
    quick: id === "needs_you" || id === "in_progress" ? id : null,
    picks: { ...filters.picks, status: id === "canceled" ? "canceled" : null },
  };
}

/** Show or a saved set: exactly these picks, so "Show N jobs" is the number that follows. */
export const applyPicks = (filters: TabFilters, picks: SearchPicks): TabFilters => ({
  ...filters,
  quick: null,
  picks,
});

const actionsIn = (businesses: BusinessActions, businessId: string) => businesses[businessId] ?? [];

/** Needs you is only for someone who sees every job: ignored when that was taken away. */
export const allowedFilters = (
  businesses: BusinessActions,
  businessId: string,
  filters: TabFilters,
): TabFilters =>
  filters.quick === "needs_you" && !seesAll(actionsIn(businesses, businessId))
    ? { ...filters, quick: null }
    : filters;

export function jobsChips(
  ctx: SearchContext,
  businesses: BusinessActions,
  { quick, picks }: TabFilters,
  needsYouJobs: number | undefined,
): FilterChip[] {
  const isCanceled = picks.status === "canceled";
  const needsYou = {
    id: "needs_you",
    label: needsYouJobs
      ? t("search.chip.needsYouCount", { count: needsYouJobs })
      : t("search.chip.needsYou"),
    on: quick === "needs_you",
  };
  // Canceled has its own chip already.
  const picked = pickChips(isCanceled ? { ...picks, status: null } : picks, ctx);
  return [
    { id: "all", label: t("search.chip.all"), on: quick === null && picks.status === null },
    ...(seesAll(actionsIn(businesses, ctx.businessId)) ? [needsYou] : []),
    { id: "in_progress", label: t("search.chip.inProgress"), on: quick === "in_progress" },
    { id: "canceled", label: statusLabel("canceled"), on: isCanceled },
    ...picked.map((label, index) => ({ id: `pick-${index}`, label, on: true })),
    { id: "filters", label: filtersChip(picks), on: false },
  ];
}

const IN_PROGRESS: JobStatus[] = ["on_the_way", "arrived"];

/** What to ask: the table with its groups needs `job.view_all`; anyone else asks for their own jobs. */
export function jobsAsk(
  ctx: SearchContext,
  businesses: BusinessActions,
  { quick, picks, q }: TabFilters,
  cursor?: string,
) {
  const body = {
    ...jobsQuery(ctx, picks, q, cursor),
    businessId: ctx.businessId,
    ...(quick === "in_progress" ? { statuses: [...IN_PROGRESS] } : {}),
  };
  if (!seesAll(actionsIn(businesses, ctx.businessId))) return { kind: "own", body } as const;
  return {
    kind: "table",
    body: quick === "needs_you" ? { ...body, needsYou: true as const } : body,
  } as const;
}

export type RowButton =
  | {
      kind: "assign";
      label: string;
      /** Read aloud: which job it is about. */
      name: string;
      route: NonNullable<ReturnType<typeof whoTakesItRoute>>;
    }
  | { kind: "call"; label: string; name: string; url: string };

export interface JobRow {
  id: string;
  title: string;
  line: string;
  tone: ListRowTone;
  amount: string | null;
  button: RowButton | null;
  opens: ReturnType<typeof jobRowRoute>;
}

export interface JobRowGroup {
  id: string;
  /** None on a tech's own list. */
  title?: string;
  count?: string;
  rows: JobRow[];
}

interface View {
  /** When the list was read: minutes late count from then. */
  now: Date;
  businessId: string;
  businesses: BusinessActions;
  me: Me;
}

const commas = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(", ");
const dayText = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat(LOCALE, { month: "short", day: "numeric", timeZone }).format(
    new Date(at),
  );
const timeText = (at: string, timeZone: string) => formatTime(at, { locale: LOCALE, timeZone });
const statusText = (status: JobStatus) => t(`status.${statusWord(status)}`);

const titleOf = ({ customerName, jobType, number }: JobListItem) =>
  customerName
    ? t("search.rowTitleNamed", { customer: customerName, type: jobType.name })
    : t("search.rowTitle", { type: jobType.name, number });

function spanText(since: string, now: Date): string {
  const { unit, values } = spanOf(minutesSince(since, now));
  return t(`search.span.${unit}`, values);
}

/** What a job that needs you says, or null for any other. */
function needsYouLine(
  job: JobsTableRow,
  { today, timeZone }: JobsTablePage,
  now: Date,
): Pick<JobRow, "line" | "tone"> | null {
  const { needsYou, start } = job;
  const tech = personName(job.techName);
  if (needsYou === "no_tech") {
    const day = job.day === today ? null : dayText(start, timeZone);
    const when = commas([day, timeText(start, timeZone)]);
    return { line: t("search.line.noTech", { when }), tone: "warning" };
  }
  if (needsYou === "not_closed") {
    const day = dayText(start, timeZone);
    return { line: t("search.line.notClosed", { day, tech }), tone: "warning" };
  }
  const note = needsYou === "late" ? lateNote(job, now) : null;
  if (!note) return null;
  const time = spanText(note.since, now);
  return note.kind === "late"
    ? { line: t("search.line.late", { tech, time }), tone: "error" }
    : { line: t("search.line.onTheWay", { tech, time }), tone: "warning" };
}

function buttonOf(job: JobsTableRow, title: string, view: View): RowButton | null {
  if (job.needsYou === "no_tech") {
    const route = whoTakesItRoute(job, view.businessId, view.businesses);
    const label = t("whoTakesIt.assign");
    return (
      route && { kind: "assign", label, name: t("whoTakesIt.assignJob", { job: title }), route }
    );
  }
  if (job.needsYou === null || !job.techPhone) return null;
  return {
    kind: "call",
    label: t("search.call"),
    name: t("search.callAbout", { tech: personName(job.techName), job: title }),
    url: callUrl(job.techPhone),
  };
}

/** The quote of an open job, the money of a done one; nothing when canceled. */
function amountOf(job: JobsTableRow): string | null {
  if (job.status === "done") return paidText(job);
  if (job.status === "canceled" || job.quotedPriceCents === null) return null;
  return t("search.quote", { amount: moneyText(job.quotedPriceCents) });
}
const paidText = ({ status, amountCents }: JobListItem) =>
  status === "done" && amountCents !== null ? moneyText(amountCents) : null;

const opensOf = (job: JobListItem, { businessId, businesses, me }: View) =>
  jobRowRoute(job, actionsIn(businesses, businessId), businessId, me);

function tableRow(job: JobsTableRow, page: JobsTablePage, view: View): JobRow {
  const title = titleOf(job);
  const tech = job.techId ? personName(job.techName) : null;
  const calm = {
    line: commas([timeText(job.start, page.timeZone), tech, statusText(job.status)]),
    tone: "neutral",
  } as const;
  return {
    id: job.id,
    title,
    ...(needsYouLine(job, page, view.now) ?? calm),
    amount: job.needsYou ? null : amountOf(job),
    button: buttonOf(job, title, view),
    opens: opensOf(job, view),
  };
}

const GROUP_TITLES: Record<Exclude<JobsGroupKind, "other_day">, TextKey> = {
  needs_you: "search.group.needsYou",
  rest_of_today: "search.group.restOfToday",
  today: "search.group.today",
  tomorrow: "search.group.tomorrow",
  yesterday: "search.group.yesterday",
};

/** The groups in the API's order, with the API's count of the whole group. */
export function jobGroups(page: JobsTablePage, view: View): JobRowGroup[] {
  const { today } = page;
  const hasNeedsYou = page.groups.some((group) => group.day === null);
  return page.groups.map(({ day, jobs }) => {
    const kind = jobsGroupKind(day, today, hasNeedsYou);
    return {
      id: day ?? "needs-you",
      title: kind === "other_day" ? jobsDayText(day ?? today, today) : t(GROUP_TITLES[kind]),
      count: String(jobs),
      rows: jobsGroupRows(page, day).map((job) => tableRow(job, page, view)),
    };
  });
}

/** A tech's own jobs, newest first: no groups, so each line says its day. */
export const ownRows = (
  items: readonly JobListItem[],
  view: View & { timeZone: string },
): JobRow[] =>
  items.map((job) => ({
    id: job.id,
    title: titleOf(job),
    line: commas([
      dayText(job.start, view.timeZone),
      timeText(job.start, view.timeZone),
      statusText(job.status),
    ]),
    tone: "neutral",
    amount: paidText(job),
    button: null,
    opens: opensOf(job, view),
  }));

/** "23 jobs" and "$2,980 total" of the done jobs, only over a narrowed list. */
export function tableTotals({ totals }: JobsTablePage, filters: TabFilters) {
  if (!isNarrowed(filters)) return null;
  const { jobs, paidCents } = totals;
  return jobsLine([{ businessId: "", jobs, amountCents: paidCents }], "");
}

/** An empty list: narrowed, only Needs you on, or no job at all. */
export function emptyCard(filters: TabFilters): StateWords {
  const isOnlyNeedsYou = filters.quick === "needs_you" && !isNarrowed({ ...filters, quick: null });
  if (isOnlyNeedsYou) return { title: t("search.nothingNeedsYou"), action: null };
  if (isNarrowed(filters)) return stateCard("empty");
  return { title: t("search.none"), action: null, pose: "asleep" };
}

/** Nothing to search in: no job at all, or no internet. Typed words or a pick keep the box and chips. */
export const isQuiet = (state: JobsListState, typed: string, filters: TabFilters): boolean =>
  (state === "empty" || state === "offline") &&
  typed === "" &&
  emptyCard(filters).pose === "asleep";
