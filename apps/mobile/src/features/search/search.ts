// The Jobs tab (F10, B153): the filtered job list, the filter sheet and Save as. The API decides
// the list, the totals and the saved sets; this builds the asks, the words and the states.
// Spec: agent-os/specs/2026-12-15-1025-search-extras

import type { ApiResult } from "@jovi/shared";
import {
  activeJobStatuses,
  addDays,
  type BusinessActions,
  businessClock,
  businessTimeToUtc,
  type Calendar,
  type JobFilters,
  type JobListItem,
  type JobSearchPage,
  type JobStatus,
  MAX_SAVED_FILTERS,
  monthBounds,
  type PaymentMethod,
  type SavedDateRange,
  type SavedFilter,
  type SavedJobFilters,
  weekStart,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { ownerJobRoute } from "../owner-job";
import { pastJobRoute } from "../past-job";
import type { jobRoute } from "../tech-job";
import { MIN_QUERY_CHARS } from "./search-box";

// One locale for money and dates until the app picks one per user (as history).
const LOCALE = "en-US";

export interface SearchContext {
  businessId: string;
  /** IANA zone of the business; date picks follow it. */
  timeZone: string;
  /** yyyy-mm-dd today in the business time zone. */
  today: string;
}

export type StatusPick = "open" | "done" | "canceled";
export interface TechPick {
  id: string;
  name: string;
}

/** One pick per group, as the B27 sheet. null: the group is not picked. */
export interface SearchPicks {
  date: SavedDateRange | null;
  status: StatusPick | null;
  tech: TechPick | null;
  payment: PaymentMethod | null;
}

export const dateChoices: SavedDateRange[] = ["this_week", "this_month", "last_month"];
export const statusChoices: StatusPick[] = ["open", "done", "canceled"];
export const paymentChoices: PaymentMethod[] = ["cash", "card", "check", "zelle", "venmo"];

/** Open in the sheet: every status before a close (as B24 and B27). */
const statusesOf: Record<StatusPick, JobStatus[]> = {
  open: ["new", "offered", "accepted", "on_the_way", "arrived"],
  done: ["done"],
  canceled: ["canceled"],
};

export const noPicks = (): SearchPicks => ({ date: null, status: null, tech: null, payment: null });
export const resetPicks = (): SearchPicks => noPicks();
/** Clear filters on the empty state: no picks and no search text. */
export const clearAll = () => ({ picks: noPicks(), q: "" });

/** The business shown until a business picker exists (B41): the first by id, as history. */
export const jobsBusiness = (businesses: BusinessActions): string | null =>
  Object.keys(businesses).sort()[0] ?? null;

const previousMonth = (month: string) => {
  const [year, m] = month.split("-").map(Number) as [number, number];
  const index = year * 12 + (m - 1) - 1;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
};

/** [from, to) in UTC of a date pick, by the business time zone. Weeks start on Monday. */
export function dateBounds(
  range: SavedDateRange,
  today: string,
  timeZone: string,
): { from: string; to: string } {
  if (range === "this_week") {
    const monday = weekStart(today);
    return {
      from: businessTimeToUtc(monday, 0, timeZone).toISOString(),
      to: businessTimeToUtc(addDays(monday, 7), 0, timeZone).toISOString(),
    };
  }
  const month = today.slice(0, 7);
  return monthBounds(range === "this_month" ? month : previousMonth(month), timeZone);
}

function filtersOf(ctx: SearchContext, picks: SearchPicks, q: string): JobFilters {
  const text = q.trim();
  return {
    businessId: ctx.businessId,
    ...(text.length >= MIN_QUERY_CHARS ? { q: text } : {}),
    ...(picks.status ? { statuses: [...statusesOf[picks.status]] } : {}),
    ...(picks.tech ? { techIds: [picks.tech.id] } : {}),
    ...(picks.payment ? { paymentMethods: [picks.payment] } : {}),
    ...(picks.date ? dateBounds(picks.date, ctx.today, ctx.timeZone) : {}),
  };
}

/** searchJobs body for one page of the list. */
export const jobsQuery = (ctx: SearchContext, picks: SearchPicks, q: string, cursor?: string) => ({
  ...filtersOf(ctx, picks, q),
  ...(cursor === undefined ? {} : { cursor }),
});

/** "Show N jobs" asks the count only: one row, the totals carry the number. */
export const showCountQuery = (ctx: SearchContext, picks: SearchPicks, q: string) => ({
  ...filtersOf(ctx, picks, q),
  limit: 1,
});

export const nextJobsCursor = (page: JobSearchPage): string | undefined =>
  page.nextCursor ?? undefined;

const totalsOf = (totals: JobSearchPage["totals"], businessId: string) =>
  totals.find((line) => line.businessId === businessId) ?? { jobs: 0, amountCents: 0 };

const money = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const wholeDollars = (cents: number) => money.format(cents / 100);

/** "23 jobs" and "$2,980 total" of the shown business. */
export function jobsLine(totals: JobSearchPage["totals"], businessId: string) {
  const line = totalsOf(totals, businessId);
  return {
    jobs: t("search.jobs", { count: line.jobs }),
    total: t("search.total", { amount: wholeDollars(line.amountCents) }),
  };
}

export const showButtonLabel = (totals: JobSearchPage["totals"], businessId: string): string =>
  t("search.showJobs", { count: totalsOf(totals, businessId).jobs });

// No job type icon or chevron yet: @jovi/ui has neither (IconButton draws only chevron-back).
export interface JobRow {
  id: string;
  title: string;
  subtitle: string;
  amount: string;
}

/** "Car lockout · #1042" / "Maria Lopez · Dec 10" (hidden customer: the tech) / "$180" if done. */
export function jobRow(item: JobListItem, timeZone: string): JobRow {
  const day = new Intl.DateTimeFormat(LOCALE, { month: "short", day: "numeric", timeZone }).format(
    new Date(item.start),
  );
  const who = item.customerName ?? (item.techId ? personName(item.techName) : null);
  return {
    id: item.id,
    title: t("search.rowTitle", { type: item.jobType.name, number: item.number }),
    subtitle: who === null ? day : `${who} · ${day}`,
    amount:
      item.status === "done" && item.amountCents !== null ? wholeDollars(item.amountCents) : "",
  };
}

/** The signed-in person, and the job page's route (the tech-job door loads React Native). */
export interface Me {
  userId: string;
  jobRoute: typeof jobRoute;
}

/**
 * Where a tap on a row goes, or null. An open job opens Owner job (B187) for someone who sees
 * every job and manages the team; a done job opens Past job (B316) for anyone who sees every
 * job. A tech's own active job opens the job page (B368), by the rule of its read, getJobWork.
 * The rest opens nothing. Routes come from their features' doors.
 */
export function jobRowRoute(
  item: JobListItem,
  actions: readonly string[],
  businessId: string,
  me: Me,
) {
  const canSeeAll = seesAll(actions);
  if (canSeeAll && item.status === "done") return pastJobRoute(item.id, businessId);
  const isOpen = statusesOf.open.includes(item.status);
  if (canSeeAll && isOpen && actions.includes("team.manage")) {
    return ownerJobRoute(item.id, businessId);
  }
  const isActive = activeJobStatuses.some((status) => status === item.status);
  const isMine = item.techId === me.userId && actions.includes("job.update_status");
  return isActive && isMine ? me.jobRoute(businessId, item.id) : null;
}

/** The owner's Technician group reads today's calendar; a tech sees only own jobs, so none. */
const seesAll = (actions: readonly string[]) => actions.includes("job.view_all");

export const techCalendarQuery = (ctx: SearchContext, actions: readonly string[]) =>
  seesAll(actions) ? { businessId: ctx.businessId, from: ctx.today, days: 1 } : null;

export function techChoices(
  actions: readonly string[],
  calendar: Calendar | undefined,
): TechPick[] | null {
  if (!seesAll(actions)) return null;
  return (calendar?.techs ?? []).map((tech) => ({ id: tech.id, name: tech.name }));
}

const monthName = (today: string) =>
  new Intl.DateTimeFormat(LOCALE, { month: "long", timeZone: "UTC" }).format(
    new Date(`${today.slice(0, 7)}-01T00:00:00Z`),
  );

export function dateLabel(range: SavedDateRange, today: string): string {
  if (range === "this_week") return t("search.thisWeek");
  if (range === "last_month") return t("search.lastMonth");
  return monthName(today);
}
export const statusLabel = (status: StatusPick) => t(`search.status.${status}`);
export const paymentLabel = (method: PaymentMethod) => t(`close.method.${method}`);

const pickedCount = (picks: SearchPicks) =>
  [picks.date, picks.status, picks.tech, picks.payment].filter((pick) => pick !== null).length;

/** "Filters · 3", or "Filters" with nothing picked. */
export function filtersChip(picks: SearchPicks): string {
  const count = pickedCount(picks);
  return count === 0 ? t("search.filters") : t("search.filtersCount", { count });
}

/** One chip per pick after "Filters": date, tech, payment, status. */
export function pickChips(picks: SearchPicks, ctx: SearchContext): string[] {
  return [
    picks.date ? dateLabel(picks.date, ctx.today) : null,
    picks.tech?.name ?? null,
    picks.payment ? paymentLabel(picks.payment) : null,
    picks.status ? statusLabel(picks.status) : null,
  ].filter((chip): chip is string => chip !== null);
}

/**
 * "Dani · cash": tech, then payment, then date, then status (names keep their case). The date
 * part is relative ("this month"), as the saved set is.
 */
export function saveName(picks: SearchPicks): string {
  return [
    picks.tech?.name ?? null,
    picks.payment ? paymentLabel(picks.payment).toLowerCase() : null,
    picks.date ? t(`search.saveDate.${picks.date}`) : null,
    picks.status ? statusLabel(picks.status).toLowerCase() : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");
}

/** The picks as saved: the date stays relative, never fixed bounds. */
export function savedFiltersOf(picks: SearchPicks): SavedJobFilters {
  return {
    ...(picks.tech ? { techIds: [picks.tech.id] } : {}),
    ...(picks.payment ? { paymentMethods: [picks.payment] } : {}),
    ...(picks.date ? { date: picks.date } : {}),
    ...(picks.status ? { statuses: [...statusesOf[picks.status]] } : {}),
  };
}

const sameList = (a: readonly string[] | undefined, b: readonly string[] | undefined) =>
  [...(a ?? [])].sort().join() === [...(b ?? [])].sort().join();

const sameFilters = (a: SavedJobFilters, b: SavedJobFilters) =>
  a.date === b.date &&
  sameList(a.statuses, b.statuses) &&
  sameList(a.techIds, b.techIds) &&
  sameList(a.paymentMethods, b.paymentMethods);

const isSaved = (picks: SearchPicks, sets: readonly SavedFilter[]) => {
  const filters = savedFiltersOf(picks);
  return sets.some((set) => sameFilters(set.filters, filters));
};

/** The Save as toggle; null with nothing picked. On and saved when a saved set has these picks. */
export function saveToggle(
  picks: SearchPicks,
  sets: readonly SavedFilter[],
): { label: string; on: boolean; saved: boolean } | null {
  if (pickedCount(picks) === 0) return null;
  const saved = isSaved(picks, sets);
  return { label: t("search.saveAs", { name: saveName(picks) }), on: saved, saved };
}

export type SaveSet = (body: {
  businessId: string;
  name: string;
  filters: SavedJobFilters;
}) => Promise<ApiResult<{ savedFilter: SavedFilter }>>;

export interface PressShowInput {
  ctx: SearchContext;
  picks: SearchPicks;
  /** The toggle as the person left it. */
  saveOn: boolean;
  savedSets: readonly SavedFilter[];
  save: SaveSet;
  apply(picks: SearchPicks): void;
}

/** Saves the picks as a set (auto name, relative date). null when saved, else the message. */
async function savePicks(
  ctx: SearchContext,
  picks: SearchPicks,
  save: SaveSet,
  failed: string,
): Promise<string | null> {
  try {
    const saved = await save({
      businessId: ctx.businessId,
      name: saveName(picks),
      filters: savedFiltersOf(picks),
    });
    if (saved.ok) return null;
    return saved.error.code === "too_many_saved_filters"
      ? t("search.tooMany", { count: MAX_SAVED_FILTERS })
      : failed;
  } catch (error) {
    // A throw outside the API answer. Logged with a constant text and the error's name only (no
    // filter data); Sentry waits on ADR 0005, as use-close-preview.
    console.error("saved filter save failed", error instanceof Error ? error.name : "unknown");
    return failed;
  }
}

/**
 * Show: saves the set when the toggle is on and it is new, then applies the picks. A failed save
 * still applies them; the sheet shows the message.
 */
export async function pressShow(input: PressShowInput): Promise<{ message: string | null }> {
  const { ctx, picks } = input;
  const message =
    input.saveOn && pickedCount(picks) > 0 && !isSaved(picks, input.savedSets)
      ? await savePicks(ctx, picks, input.save, t("search.saveFailed"))
      : null;
  input.apply(picks);
  return { message };
}

// Saved sets sheet (B199, design N.6): the bookmark on the Jobs title row opens it.

/** Every member may pick and save sets (B153), so every member gets the bookmark. */
export const bookmarkButton = () => ({
  icon: "bookmark" as const,
  label: t("search.savedSets.title"),
});

/** listSavedFilters query: the shown business only. */
export const savedSetsQuery = (ctx: SearchContext) => ({ businessId: ctx.businessId });

const statusPickOf = (statuses: readonly JobStatus[] | undefined): StatusPick | null =>
  statuses?.length
    ? (statusChoices.find((pick) => sameList(statusesOf[pick], statuses)) ?? null)
    : null;

/**
 * A set's filters as list picks (the reverse of savedFiltersOf). A tech id not among the known
 * techs keeps its id and reads "Technician"; searchJobs re-checks access. One pick per group, as
 * the filter sheet: only that sheet saves sets, so a set holds one tech, one payment and one
 * status chip's list (shape.md "Pick a set").
 */
export function picksOf(set: SavedFilter, techs: readonly TechPick[] | null): SearchPicks {
  const { techIds, paymentMethods, statuses, date } = set.filters;
  const techId = techIds?.[0];
  return {
    date: date ?? null,
    status: statusPickOf(statuses),
    tech:
      techId === undefined
        ? null
        : (techs?.find((tech) => tech.id === techId) ?? {
            id: techId,
            name: t("search.technician"),
          }),
    payment: paymentMethods?.[0] ?? null,
  };
}

/** Picking a set: its picks, the typed text stays (the screen closes the sheet). */
export const pickSet = (set: SavedFilter, techs: readonly TechPick[] | null, q: string) => ({
  picks: picksOf(set, techs),
  q,
});

const summaryDate: Record<SavedDateRange, () => string> = {
  this_week: () => t("search.thisWeek"),
  this_month: () => t("search.savedSets.thisMonth"),
  last_month: () => t("search.lastMonth"),
};

/** "Tech: Mike · This week": tech, status, payment, then the date or "Any time". */
export function savedSetSummary(set: SavedFilter, techs: readonly TechPick[] | null): string {
  const picks = picksOf(set, techs);
  return [
    picks.tech ? t("search.savedSets.tech", { name: picks.tech.name }) : null,
    picks.status ? t("search.savedSets.status", { status: statusLabel(picks.status) }) : null,
    picks.payment ? t("search.savedSets.payment", { method: paymentLabel(picks.payment) }) : null,
    picks.date ? summaryDate[picks.date]() : t("search.savedSets.anyTime"),
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");
}

export interface SavedSetsView {
  title: string;
  subtitle: string;
  /** In the API order (last changed first). */
  rows: { id: string; name: string; summary: string }[];
  /** null with nothing picked: a save needs one filter. */
  save: string | null;
  /** A save is running: the button waits, so a double tap sends one save. */
  saving: boolean;
}

export function savedSetsView(
  sets: readonly SavedFilter[],
  picks: SearchPicks,
  techs: readonly TechPick[] | null,
  saving = false,
): SavedSetsView {
  return {
    title: t("search.savedSets.title"),
    subtitle: t("search.savedSets.subtitle"),
    rows: sets.map((set) => ({ id: set.id, name: set.name, summary: savedSetSummary(set, techs) })),
    save: pickedCount(picks) === 0 ? null : t("search.savedSets.save"),
    saving,
  };
}

/** Save current filters: the sheet stays open, to list the new set or say why it failed. */
export async function pressSaveCurrent(input: {
  ctx: SearchContext;
  picks: SearchPicks;
  save: SaveSet;
}): Promise<{ message: string | null; sheetOpen: true }> {
  const message = await savePicks(
    input.ctx,
    input.picks,
    input.save,
    t("search.savedSets.saveFailed"),
  );
  return { message, sheetOpen: true };
}

export type JobsListState = "loading" | "offline" | "failed" | "empty" | "ready";

/** Which state the list shows. A failed reload keeps the list. */
export function jobsListState(query: {
  isPending: boolean;
  data: JobSearchPage | undefined;
  offline: boolean;
}): JobsListState {
  if (query.data) return query.data.items.length === 0 ? "empty" : "ready";
  if (query.isPending) return "loading";
  return query.offline ? "offline" : "failed";
}

export type StateAction = { kind: "clear" | "retry"; label: string } | null;

/** The card of a state: its words and its one button. "ready" shows no card. */
export function stateCard(state: JobsListState): { title: string; action: StateAction } {
  switch (state) {
    case "loading":
      return { title: t("search.loading"), action: null };
    case "empty":
      return { title: t("search.empty"), action: { kind: "clear", label: t("search.clear") } };
    case "failed":
      return { title: t("search.failed"), action: { kind: "retry", label: t("search.retry") } };
    case "offline":
      return {
        title: t("search.offline"),
        action: { kind: "retry", label: t("search.checkConnection") },
      };
    case "ready":
      return { title: "", action: null };
  }
}

export function runStateAction(
  action: StateAction,
  run: { refetch: () => void; clear: () => void },
): void {
  if (action?.kind === "clear") run.clear();
  else if (action?.kind === "retry") run.refetch();
}

/** Today (yyyy-mm-dd) in the business time zone. */
export const businessToday = (now: Date, timeZone: string): string =>
  businessClock(now, timeZone).day;
