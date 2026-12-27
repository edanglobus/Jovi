// The Jobs tab in the new look (B505): its chips, what it asks, its groups, and what each row says
// and can do. The API picks, orders and counts; this only says it.
// Specs: agent-os/specs/2026-12-23-1646-phone-jobs-v4, 2026-12-26-0615-phone-unpaid (B589)
import {
  type BusinessActions,
  callUrl,
  type JobListItem,
  type JobStatus,
  type JobsGroupKind,
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  jobsGroupRows,
  statusWord,
  type UnpaidInvoice,
} from "@jovi/shared";
import type { FilterChip, ListRowTone } from "@jovi/ui";
import { personName, type TextKey, t } from "../../i18n";
import {
  commas,
  dayText,
  jobRowRoute,
  jobTitle,
  lateLine,
  type Me,
  moneyText,
  noTechLine,
  originalText,
  seesAll,
  timeText,
} from "../job-words";
import { whoTakesItRoute } from "../who-takes-it";
import {
  filtersChip,
  type JobsListState,
  jobsLine,
  jobsQuery,
  noPicks,
  pickChips,
  type SearchContext,
  type SearchPicks,
  type StateWords,
  stateCard,
  statusLabel,
} from "./search";

/** What narrows the list. The Canceled chip is the sheet's own Canceled, so it is in `picks`. */
export interface TabFilters {
  quick: "needs_you" | "in_progress" | "unpaid" | null;
  picks: SearchPicks;
  q: string;
}

export const noFilters = (): TabFilters => ({ quick: null, picks: noPicks(), q: "" });

const isNarrowed = ({ quick, picks, q }: TabFilters) =>
  quick !== null || q.trim() !== "" || Object.values(picks).some((pick) => pick !== null);

/** All, Needs you, In progress, Unpaid and Canceled are one choice; any other chip opens the filter sheet. */
const QUICK_CHIPS = ["all", "needs_you", "in_progress", "unpaid", "canceled"];
export const isQuickChip = (id: string) => QUICK_CHIPS.includes(id);

export function pressChip(id: string, filters: TabFilters): TabFilters {
  return {
    ...filters,
    quick: id === "needs_you" || id === "in_progress" || id === "unpaid" ? id : null,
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

/** As the invoice page. Display only: without `job.close` the API says of no job that it is unpaid. */
const seesUnpaid = (actions: readonly string[]) =>
  seesAll(actions) && actions.includes("job.close");

/** Needs you and Unpaid are only for who may see them: ignored when that was taken away. */
export const allowedFilters = (
  businesses: BusinessActions,
  businessId: string,
  filters: TabFilters,
): TabFilters => {
  const actions = actionsIn(businesses, businessId);
  const isRefused =
    (filters.quick === "needs_you" && !seesAll(actions)) ||
    (filters.quick === "unpaid" && !seesUnpaid(actions));
  return isRefused ? { ...filters, quick: null } : filters;
};

export function jobsChips(
  ctx: SearchContext,
  businesses: BusinessActions,
  { quick, picks }: TabFilters,
  needsYouJobs: number | undefined,
): FilterChip[] {
  const isCanceled = picks.status === "canceled";
  const actions = actionsIn(businesses, ctx.businessId);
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
    ...(seesAll(actions) ? [needsYou] : []),
    { id: "in_progress", label: t("search.chip.inProgress"), on: quick === "in_progress" },
    ...(seesUnpaid(actions)
      ? [{ id: "unpaid", label: t("search.chip.unpaid"), on: quick === "unpaid" }]
      : []),
    { id: "canceled", label: statusLabel("canceled"), on: isCanceled },
    ...picked.map((label, index) => ({ id: `pick-${index}`, label, on: true })),
    { id: "filters", label: filtersChip(picks), on: false },
  ];
}

/** What every ask of the table has: with it, unpaid jobs need you too. */
const IN_TABLE = { withUnpaid: true } as const;

/** The number of the Needs you chip alone, for the Jobs tab (B823): the least the table answers with it. */
export const needsYouAsk = (businessId: string) => ({ ...IN_TABLE, businessId, limit: 1 });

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
    body: {
      ...body,
      ...IN_TABLE,
      ...(quick === "needs_you" && { needsYou: true as const }),
      ...(quick === "unpaid" && { unpaid: true as const }),
    },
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
  | { kind: "call"; label: string; name: string; url: string }
  | { kind: "paid"; label: string; name: string; invoice: UnpaidInvoice };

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

const statusText = (status: JobStatus) => t(`status.${statusWord(status)}`);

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
    return { line: noTechLine(when), tone: "warning" };
  }
  if (needsYou === "not_closed") {
    const day = dayText(start, timeZone);
    return { line: t("search.line.notClosed", { day, tech }), tone: "warning" };
  }
  return needsYou === "late" ? lateLine({ ...job, tech }, now) : null;
}

/** What a row says; with an unpaid invoice, its money too. */
function lineOf(job: JobsTableRow, page: JobsTablePage, now: Date): Pick<JobRow, "line" | "tone"> {
  const { start, needsYou, unpaidInvoice, status } = job;
  const { timeZone } = page;
  const amount = unpaidInvoice && moneyText(unpaidInvoice.totalCents);
  const unpaid = amount && t("search.line.unpaid", { amount });
  const reason = needsYouLine(job, page, now);
  if (reason) return { ...reason, line: commas([reason.line, unpaid]) };
  if (needsYou === "unpaid") {
    const when = job.day === page.today ? timeText(start, timeZone) : dayText(start, timeZone);
    return { line: commas([unpaid, when]), tone: "warning" };
  }
  const line = commas([
    unpaid,
    // A file has no time of day (B856).
    job.imported ? null : timeText(start, timeZone),
    job.techId ? personName(job.techName) : job.techName,
    statusText(status),
    originalText(job, timeZone),
  ]);
  return { line, tone: unpaid ? "warning" : "neutral" };
}

/** What its reason asks for, else Mark paid when the customer still owes. */
const buttonOf = (job: JobsTableRow, title: string, view: View): RowButton | null =>
  reasonButton(job, title, view) ?? payButton(job, title);

const payButton = ({ unpaidInvoice }: JobsTableRow, title: string): RowButton | null =>
  unpaidInvoice && {
    kind: "paid",
    label: t("search.markPaid"),
    name: t("search.markPaidFor", { job: title }),
    invoice: unpaidInvoice,
  };

function reasonButton(job: JobsTableRow, title: string, view: View): RowButton | null {
  if (job.needsYou === "no_tech") {
    const route = whoTakesItRoute(job, view.businessId, view.businesses);
    const label = t("whoTakesIt.assign");
    return (
      route && { kind: "assign", label, name: t("whoTakesIt.assignJob", { job: title }), route }
    );
  }
  if ((job.needsYou !== "late" && job.needsYou !== "not_closed") || !job.techPhone) return null;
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
/** What the customer paid, tax too (B721), as the paid sum under the list. */
const paidText = ({ status, amountCents, taxCents }: JobListItem) =>
  status === "done" && amountCents !== null ? moneyText(amountCents + (taxCents ?? 0)) : null;

const opensOf = (job: JobListItem, { businessId, businesses, me }: View) =>
  jobRowRoute(job, actionsIn(businesses, businessId), businessId, me);

function tableRow(job: JobsTableRow, page: JobsTablePage, view: View): JobRow {
  const title = jobTitle(job);
  return {
    id: job.id,
    title,
    ...lineOf(job, page, view.now),
    amount: job.needsYou || job.unpaidInvoice ? null : amountOf(job),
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
    title: jobTitle(job),
    line: commas([
      dayText(job.start, view.timeZone),
      timeText(job.start, view.timeZone),
      statusText(job.status),
      originalText(job, view.timeZone),
    ]),
    tone: "neutral",
    amount: paidText(job),
    button: null,
    opens: opensOf(job, view),
  }));

/** "23 jobs" and "$2,980 total" of the done jobs, or what is paid and unpaid; only over a narrowed list. */
export function tableTotals({ totals }: JobsTablePage, filters: TabFilters) {
  if (!isNarrowed(filters)) return null;
  const { jobs, paidCents, unpaidCents } = totals;
  const line = jobsLine([{ businessId: "", jobs, amountCents: paidCents }], "");
  if (unpaidCents === 0) return line;
  const paid = paidCents > 0 ? t("search.paidMoney", { amount: moneyText(paidCents) }) : null;
  const total = commas([paid, t("search.unpaidMoney", { amount: moneyText(unpaidCents) })]);
  return { ...line, total };
}

/** An empty list: narrowed, only Needs you or Unpaid on, or no job at all. */
export function emptyCard(filters: TabFilters): StateWords {
  const only = isNarrowed({ ...filters, quick: null }) ? null : filters.quick;
  if (only === "needs_you") return { title: t("search.nothingNeedsYou"), action: null };
  if (only === "unpaid") {
    return { ...stateCard("empty"), title: t("search.noUnpaid"), body: t("search.noUnpaidBody") };
  }
  if (isNarrowed(filters)) return stateCard("empty");
  return { title: t("search.none"), action: null, pose: "asleep" };
}

/** Nothing to search in: no job at all, or no internet. Typed words or a pick keep the box and chips. */
export const isQuiet = (state: JobsListState, typed: string, filters: TabFilters): boolean =>
  (state === "empty" || state === "offline") &&
  typed === "" &&
  emptyCard(filters).pose === "asleep";
