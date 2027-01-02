// The Jobs tab in the new look (B505): its chips, what it asks, its groups, and what each row says
// and can do. The API picks, orders and counts; this only says it.
// Specs: agent-os/specs/2026-12-23-1646-phone-jobs-v4, 2026-12-26-0615-phone-unpaid (B589)
import {
  addDays,
  type BusinessActions,
  businessClock,
  callUrl,
  type JobListItem,
  type JobStatus,
  type JobsGroupKind,
  type JobsGroupView,
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  jobsGroupViews,
  owedOn,
  type StepColor,
  shortAddress,
  statusWord,
  type TodayPart,
  todayPartOf,
  type UnpaidInvoice,
} from "@jovi/shared";
import type { FilterChip, ListRowTone } from "@jovi/ui";
import { personName, type TextKey, t } from "../../i18n";
import { jobRowRoute, type Me, seesAll } from "../job-routes";
import {
  callLabel,
  callTechLabel,
  commas,
  dayText,
  jobTitle,
  lateLine,
  moneyText,
  noTechLine,
  originalText,
  timeText,
} from "../job-words";
import { owedText, toMarkPaid, type UnpaidJob } from "../not-paid";
import { changeTechRoute, whoTakesItRoute } from "../who-takes-it";
import { GROUP_COLORS, type RowLook, rowLook } from "./jobs-look";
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
  type StatusPick,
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
const QUICK_CHIPS = ["all", "needs_you", "in_progress", "unpaid", "canceled", "to_do", "done"];
/** A chip that is a status of the sheet. */
const CHIP_STATUS: Record<string, StatusPick | undefined> = {
  to_do: "open",
  done: "done",
  canceled: "canceled",
};
export const isQuickChip = (id: string) => QUICK_CHIPS.includes(id);

export function pressChip(id: string, filters: TabFilters): TabFilters {
  return {
    ...filters,
    quick: id === "needs_you" || id === "in_progress" || id === "unpaid" ? id : null,
    picks: { ...filters.picks, status: CHIP_STATUS[id] ?? null },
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
    color: "needsTech" as const,
  };
  // Canceled has its own chip already.
  const picked = pickChips(isCanceled ? { ...picks, status: null } : picks, ctx);
  return [
    { id: "all", label: t("search.chip.all"), on: quick === null && picks.status === null },
    ...(seesAll(actions) ? [needsYou] : []),
    {
      id: "in_progress",
      label: t("search.chip.inProgress"),
      on: quick === "in_progress",
      color: "arrived",
    },
    ...(seesUnpaid(actions)
      ? [
          {
            id: "unpaid",
            label: t("search.chip.unpaid"),
            on: quick === "unpaid",
            color: "late" as const,
          },
        ]
      : []),
    { id: "canceled", label: statusLabel("canceled"), on: isCanceled, color: "waiting" },
    ...picked.map((label, index) => ({ id: `pick-${index}`, label, on: true })),
    { id: "filters", label: filtersChip(picks), on: false },
  ];
}

/** The new look (design/v4/servlex-look 21): All, To do, Done and Not paid fit side by side. What needs you is the list's first group. */
export function newJobsChips(
  ctx: SearchContext,
  businesses: BusinessActions,
  { quick, picks }: TabFilters,
): FilterChip[] {
  const { status } = picks;
  const isCanceled = status === "canceled";
  const unpaid: FilterChip = {
    id: "unpaid",
    label: t("search.chip.unpaid"),
    on: quick === "unpaid",
    color: "late",
  };
  const picked = pickChips(isCanceled ? picks : { ...picks, status: null }, ctx);
  return [
    { id: "all", label: t("search.chip.all"), on: quick === null && status === null },
    { id: "to_do", label: t("search.chip.toDo"), on: status === "open" },
    { id: "done", label: statusLabel("done"), on: status === "done", color: "done" },
    ...(seesUnpaid(actionsIn(businesses, ctx.businessId)) ? [unpaid] : []),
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

export type RowSwipe = { id: string; label: string; icon: "phone" | "users" } & (
  | { url: string }
  | { callCustomerOf: string }
  | { route: NonNullable<ReturnType<typeof changeTechRoute>> }
);

export type RowButton =
  | {
      kind: "assign";
      label: string;
      /** Read aloud: which job it is about. */
      name: string;
      route: NonNullable<ReturnType<typeof whoTakesItRoute>>;
    }
  | { kind: "call"; label: string; name: string; url: string }
  | { kind: "paid"; label: string; name: string; toPay: ToPay };

/** What Mark paid is about: a job closed as not paid (B933), else its sent invoice. */
export type ToPay =
  | { job: UnpaidJob }
  | { invoice: UnpaidInvoice & { customerName: string | null } };

export interface JobRow {
  id: string;
  title: string;
  /** The customer, who stands out in the title. */
  lead: string | null;
  line: string;
  tone: ListRowTone;
  amount: string | null;
  button: RowButton | null;
  opens: ReturnType<typeof jobRowRoute>;
  look: RowLook;
  /** Behind the row in the new look (B929), two at most. */
  swipe: RowSwipe[];
}

export interface JobRowGroup {
  id: string;
  /** None on a tech's own list. */
  title?: string;
  count?: string;
  color?: StepColor;
  /** At the end of its title in the new look, in place of how many: "$396.50". */
  end?: string;
  /** Done today: it starts as one line, when there is something to do over it. */
  isFinished?: boolean;
  rows: JobRow[];
}

interface View {
  /** When the list was read: minutes late count from then. */
  now: Date;
  businessId: string;
  businesses: BusinessActions;
  me: Me;
  /** Nobody else can go (B1017): a job is theirs to take, with no word of a tech. */
  worksAlone?: boolean;
}

const statusText = (status: JobStatus) => t(`status.${statusWord(status)}`);

/** What a job that needs you says, or null for any other. */
function needsYouLine(
  job: JobsTableRow,
  { today, timeZone }: JobsTablePage,
  { now, me, worksAlone }: View,
): Pick<JobRow, "line" | "tone"> | null {
  const { needsYou, start } = job;
  const isMine = job.techId !== null && job.techId === me?.userId;
  const tech = personName(job.techName);
  if (needsYou === "no_tech") {
    const day = job.day === today ? null : dayText(start, timeZone);
    const when = commas([day, timeText(start, timeZone)]);
    return { line: worksAlone ? when : noTechLine(when), tone: "warning" };
  }
  if (needsYou === "not_closed") {
    const day = dayText(start, timeZone);
    const line = isMine
      ? t("search.line.notClosedOwn", { day })
      : t("search.line.notClosed", { day, tech });
    return { line, tone: "warning" };
  }
  return needsYou === "late" ? lateLine({ ...job, tech, isMine }, now) : null;
}

/** What a row says; what is not paid, with its money too. */
function lineOf(
  job: JobsTableRow,
  page: JobsTablePage,
  view: View,
  part: TodayPart | null,
): Pick<JobRow, "line" | "tone"> {
  const { start, needsYou, status } = job;
  const { timeZone } = page;
  const owed = owedOn(job);
  const unpaid = owed && owedText(owed.cents);
  const reason = needsYouLine(job, page, view);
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
    isSaidByPart(status, part) ? null : statusText(status),
    originalText(job, timeZone),
  ]);
  return { line, tone: unpaid ? "warning" : "neutral" };
}

/** Still to do today is of accepted jobs and Done today of done ones, so the row does not say it again. */
const isSaidByPart = (status: JobStatus, part: TodayPart | null) =>
  (part === "to_do" && status === "accepted") || (part === "done" && status === "done");

/** What its reason asks for, else Mark paid when the customer still owes. */
const buttonOf = (job: JobsTableRow, title: string, view: View): RowButton | null =>
  reasonButton(job, title, view) ?? payButton(job, title, view);

const paidButton = (toPay: ToPay, title: string): RowButton => ({
  kind: "paid",
  label: t("search.markPaid"),
  name: t("search.markPaidFor", { job: title }),
  toPay,
});

/** Closed as not paid: the job is paid, and its invoice with it. */
function payButton(job: JobsTableRow, title: string, view: View): RowButton | null {
  const button = jobPayButton(job, title, view);
  if (button || !job.unpaidInvoice) return button;
  return paidButton({ invoice: { ...job.unpaidInvoice, customerName: job.customerName } }, title);
}

function jobPayButton(job: JobListItem, title: string, view: View): RowButton | null {
  const { businesses, businessId, me } = view;
  const unpaid = toMarkPaid(job, actionsIn(businesses, businessId), me.userId);
  return unpaid && paidButton({ job: unpaid }, title);
}

function reasonButton(job: JobsTableRow, title: string, view: View): RowButton | null {
  if (job.needsYou === "no_tech") {
    const route = whoTakesItRoute(job, view.businessId, view.businesses);
    if (!route) return null;
    const { worksAlone } = view;
    const label = t(worksAlone ? "day.take" : "whoTakesIt.assign");
    const name = worksAlone ? commas([label, title]) : t("whoTakesIt.assignJob", { job: title });
    return { kind: "assign", label, name, route };
  }
  if ((job.needsYou !== "late" && job.needsYou !== "not_closed") || !job.techPhone) return null;
  return {
    kind: "call",
    label: t("search.call"),
    name: t("search.callAbout", { tech: personName(job.techName), job: title }),
    url: callUrl(job.techPhone),
  };
}

/** The told price of an open job, the money of a done one; nothing when canceled. */
function amountOf(job: JobsTableRow): string | null {
  if (job.status === "done") return paidText(job);
  if (job.status === "canceled" || job.quotedPriceCents === null) return null;
  return moneyText(job.quotedPriceCents);
}
/** What the customer paid, tax too (B721), as the paid sum under the list. */
const paidText = ({ status, amountCents, taxCents }: JobListItem) =>
  status === "done" && amountCents !== null ? moneyText(amountCents + (taxCents ?? 0)) : null;

const opensOf = (job: JobListItem, { businessId, businesses, me }: View) =>
  jobRowRoute(job, actionsIn(businesses, businessId), businessId, me);

/** Its tech while they have the open job (B996), else the customer: the other number is on the job's page. */
function callOf(job: JobsTableRow, { businessId, businesses }: View): RowSwipe[] {
  const { id, customerName, techPhone } = job;
  if (techPhone) {
    return [{ id: "tech", label: callTechLabel(job), icon: "phone", url: callUrl(techPhone) }];
  }
  const canCall = customerName !== null && job.status !== "canceled" && !job.imported;
  return canCall && actionsIn(businesses, businessId).includes("customer.view")
    ? [{ id: "customer", label: callLabel(customerName), icon: "phone", callCustomerOf: id }]
    : [];
}

/** A call, and change who goes while the job is open. */
function swipeOf(job: JobsTableRow, view: View): RowSwipe[] {
  const change = changeTechRoute(job, view.businessId, view.businesses);
  return [
    ...callOf(job, view),
    ...(change
      ? [{ id: "change", label: t("day.changeTech"), icon: "users" as const, route: change }]
      : []),
  ];
}

function holderOf({ techId, techName }: JobsTableRow, me: Me): string {
  if (techId === null) return techName ?? "";
  return techId === me?.userId ? t("day.ownedByYou") : personName(techName);
}

function tableRow(
  job: JobsTableRow,
  page: JobsTablePage,
  view: View,
  part: TodayPart | null,
): JobRow {
  const title = jobTitle(job);
  return {
    id: job.id,
    title,
    lead: job.customerName,
    ...lineOf(job, page, view, part),
    amount: job.needsYou || owedOn(job) ? null : amountOf(job),
    button: buttonOf(job, title, view),
    opens: opensOf(job, view),
    look: rowLook(job, {
      timeZone: page.timeZone,
      tech: holderOf(job, view.me),
      day: null,
      why: whyOf(job, page, view),
      moved: originalText(job, page.timeZone),
    }),
    swipe: swipeOf(job, view),
  };
}

/** After the work: "Rekey, not paid, no price yet". */
const whyOwed = (cents: number | null) =>
  cents === null ? t("search.line.noPriceYet") : owedText(cents);

/** With no tech the button says it all, so the line is quiet, as drawn. */
const whyColor = (needsYou: JobsTableRow["needsYou"]): StepColor | undefined => {
  if (needsYou === "no_tech") return undefined;
  return needsYou === "late" ? "late" : "needsTech";
};

/** Why a row needs a look, for the new look: late and not paid are red. */
function whyOf(job: JobsTableRow, page: JobsTablePage, view: View) {
  const reason = needsYouLine(job, page, view);
  const owed = owedOn(job);
  const unpaid = owed && whyOwed(owed.cents);
  if (reason) {
    return { text: commas([reason.line, unpaid]), color: whyColor(job.needsYou) };
  }
  if (!unpaid) return null;
  // Only Needs you holds jobs of any day.
  const day =
    job.needsYou === "unpaid" && job.day !== page.today ? dayText(job.start, page.timeZone) : null;
  return { text: commas([unpaid, day]), color: "late" as const };
}

const GROUP_TITLES: Record<Exclude<JobsGroupKind, "other_day">, TextKey> = {
  needs_you: "search.group.needsYou",
  rest_of_today: "search.group.restOfToday",
  today: "search.group.today",
  tomorrow: "search.group.tomorrow",
  yesterday: "search.group.yesterday",
};

const PART_TITLES: Record<TodayPart, TextKey> = {
  now: "search.group.now",
  to_do: "search.group.toDo",
  done: "search.group.doneToday",
};

/** "Done today", or what it is when a canceled one is in it. */
const doneTitle = (jobs: readonly { status: JobStatus }[]): string =>
  t(
    jobs.some(({ status }) => status === "canceled")
      ? "search.group.doneOrCanceled"
      : "search.group.doneToday",
  );

function groupTitle(
  { day, part, rows }: JobsGroupView,
  today: string,
  hasNeedsYou: boolean,
): string {
  if (part === "done") return doneTitle(rows);
  if (part) return t(PART_TITLES[part]);
  const kind = jobsGroupKind(day, today, hasNeedsYou);
  return kind === "other_day" ? jobsDayText(day ?? today, today) : t(GROUP_TITLES[kind]);
}

function groupColor({ day, part }: JobsGroupView, today: string): StepColor {
  if (part) return GROUP_COLORS[part];
  if (day === null) return GROUP_COLORS.needs_you;
  return day < today ? GROUP_COLORS.behind : GROUP_COLORS.ahead;
}

/** The groups in the API's order, today in its parts, with the count of the whole group. */
export function jobGroups(page: JobsTablePage, view: View): JobRowGroup[] {
  const hasNeedsYou = page.groups.some((group) => group.day === null);
  return jobsGroupViews(page).map((group) => ({
    id: group.id,
    title: groupTitle(group, page.today, hasNeedsYou),
    count: String(group.jobs),
    isFinished: group.part === "done",
    color: groupColor(group, page.today),
    rows: group.rows.map((job) => tableRow(job, page, view, group.part)),
  }));
}

/** The Not paid list of the new look: one red group with its sum, and in each line the money and its day. */
export function unpaidGroup(page: JobsTablePage, view: View): JobRowGroup[] {
  const { today, timeZone, totals } = page;
  const rows = jobsGroupViews(page).flatMap((group) => group.rows);
  if (rows.length === 0) return [];
  return [
    {
      id: "unpaid",
      title: t("search.chip.unpaid"),
      color: GROUP_COLORS.unpaid,
      end: moneyText(totals.unpaidCents),
      rows: rows.map((job) => {
        const cents = owedOn(job)?.cents ?? null;
        const money = cents === null ? t("search.line.noPrice") : moneyText(cents);
        const day = job.day === today ? null : dayText(job.start, timeZone);
        const row = tableRow(job, page, view, null);
        const why = { text: commas([money, day]), color: GROUP_COLORS.unpaid };
        return {
          ...row,
          look: rowLook(job, { timeZone, tech: null, day: null, moved: null, why }),
        };
      }),
    },
  ];
}

type OwnView = View & { timeZone: string };

/** Closed as not paid: what the customer still owes. */
const ownOwed = ({ notPaid }: JobListItem): string | null =>
  notPaid ? owedText(notPaid.totalCents) : null;

/** A tech's own row; its group's title says the day when it is in one. */
function ownRow(job: JobListItem, view: OwnView, isInDay: boolean): JobRow {
  const { timeZone } = view;
  const isOpen = job.status !== "done" && job.status !== "canceled";
  const day = businessClock(new Date(job.start), timeZone).day;
  const isLeftOpen = isOpen && day < businessClock(view.now, timeZone).day;
  const time = timeText(job.start, timeZone);
  const status = job.status === "accepted" && isInDay ? null : statusText(job.status);
  const title = jobTitle(job);
  return {
    id: job.id,
    title,
    lead: job.customerName,
    line: isLeftOpen
      ? t("search.line.ownNotClosed", {
          when: isInDay ? time : commas([dayText(job.start, timeZone), time]),
        })
      : commas([
          ownOwed(job),
          isInDay ? null : dayText(job.start, timeZone),
          time,
          isInDay && isOpen && job.address ? shortAddress(job.address) : null,
          status,
          originalText(job, timeZone),
        ]),
    tone: isLeftOpen || ownOwed(job) ? "warning" : "neutral",
    amount: paidText(job),
    button: jobPayButton(job, title, view),
    opens: opensOf(job, view),
    look: ownLook(job, timeZone, { isInDay, isLeftOpen }),
    swipe: [],
  };
}

/** The same in the new look. */
function ownLook(
  job: JobListItem,
  timeZone: string,
  { isInDay, isLeftOpen }: { isInDay: boolean; isLeftOpen: boolean },
): RowLook {
  const day = isInDay ? null : dayText(job.start, timeZone);
  const when = commas([day, timeText(job.start, timeZone)]);
  const unpaid = job.notPaid
    ? { text: commas([whyOwed(job.notPaid.totalCents), day]), color: "late" as const }
    : null;
  const why = isLeftOpen
    ? { text: t("search.line.ownNotClosed", { when }), color: "needsTech" as const }
    : unpaid;
  return rowLook(job, { timeZone, tech: null, day, why, moved: originalText(job, timeZone) });
}

/** A tech's own jobs, newest first: each line says its day. */
export const ownRows = (items: readonly JobListItem[], view: OwnView): JobRow[] =>
  items.map((job) => ownRow(job, view, false));

/**
 * A tech's own jobs as they work them: now, today and the days ahead, then what is behind them. The API gives
 * the newest first, so until a day before today is read (`hasMore`) the days ahead may not be whole: one list then.
 */
export function ownGroups(
  items: readonly JobListItem[],
  view: OwnView,
  hasMore: boolean,
): JobRowGroup[] {
  const today = businessClock(view.now, view.timeZone).day;
  const all = items.map((job) => ({
    job,
    day: businessClock(new Date(job.start), view.timeZone).day,
  }));
  if (hasMore && all.every(({ day }) => day >= today)) {
    return [{ id: "own", rows: ownRows(items, view) }];
  }
  const titles: Record<string, TextKey> = {
    [today]: "search.group.today",
    [addDays(today, 1)]: "search.group.tomorrow",
    [addDays(today, -1)]: "search.group.yesterday",
  };
  const groupOf = (
    id: string,
    title: string,
    some: typeof all,
    color: StepColor = id < today ? GROUP_COLORS.behind : GROUP_COLORS.ahead,
  ): JobRowGroup => ({
    id,
    title,
    color,
    // The band says the day; Now holds jobs of any day, so there a row says its own.
    rows: some.map(({ job, day }) => ownRow(job, view, id !== "now" || day === today)),
  });
  const byDay = (some: typeof all) =>
    [...new Set(some.map(({ day }) => day))].map((day) => {
      const title = titles[day];
      const jobs = some.filter((one) => one.day === day);
      return groupOf(day, title ? t(title) : jobsDayText(day, today), jobs);
    });
  const partOf = (part: TodayPart) =>
    all.filter(({ job, day }) => day === today && todayPartOf(job) === part);
  // Under way is now, whatever day it was planned for.
  const now = all.filter(({ job }) => todayPartOf(job) === "now");
  const rest = all.filter((one) => !now.includes(one));
  const ahead = [...rest.filter(({ day }) => day > today), ...partOf("to_do")].reverse();
  const done = partOf("done");
  return [
    groupOf("now", t("search.group.now"), now, GROUP_COLORS.now),
    ...byDay(ahead),
    groupOf("done", doneTitle(done.map(({ job }) => job)), done, GROUP_COLORS.done),
    ...byDay(rest.filter(({ day }) => day < today)),
  ].filter(({ rows }) => rows.length > 0);
}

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

/** A tech's count and money: only over a narrowed list, as the owner's. */
export const ownTotals = (
  totals: Parameters<typeof jobsLine>[0],
  businessId: string,
  filters: TabFilters,
) => (isNarrowed(filters) ? jobsLine(totals, businessId) : null);

/** Done today can be one line, unless it is all there is or the list is narrowed to find something. */
export const canCloseDone = (groups: readonly JobRowGroup[], filters: TabFilters): boolean =>
  !isNarrowed(filters) && groups.some(({ isFinished }) => !isFinished);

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
