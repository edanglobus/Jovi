// The owner's dashboard on today's board (F7, design web 01). The API picks the lists by the
// business day; this counts, sorts and decides which state shows and when to ask again.
// Spec: agent-os/specs/2026-12-14-2300-web-dashboard
import {
  type Balance,
  type Board,
  type BoardJob,
  type BusinessActions,
  type Cents,
  DEFAULT_LOCALE,
  formatDate,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  firstBusinessWith,
  msToNextMinute,
  type PageState,
  pageState,
  type QueryView,
  viewAllBusiness,
} from "../ui";

const notTaken = new Set<BoardJob["status"]>(["new", "offered"]);
const isNotTaken = (job: BoardJob) => notTaken.has(job.status);

export type DashboardStats = {
  revenueCents: Cents;
  /** Total counts later today jobs too; the line splits only closed and open now jobs. */
  jobs: { total: number; done: number; moving: number; waiting: number };
  unassigned: { count: number; oldestSince: string | null };
  /** Null when the person can't see every balance (no card). */
  cash: { cents: Cents; techs: number } | null;
};

const bySince = (a: BoardJob, b: BoardJob) => Date.parse(a.since) - Date.parse(b.since);

/** A board job's title: its type, then its number (design web 01, issue 150). */
export const jobTitle = (job: Pick<BoardJob, "number" | "jobType">): string =>
  t("dashboard.jobTitle", { type: job.jobType.name, number: job.number });

/** Jobs no tech took yet, oldest first. */
export const needsAttention = (board: Board): BoardJob[] =>
  board.openNow.filter(isNotTaken).sort(bySince);

/** Taken jobs, then later today, then closed (design table order). */
export const teamJobs = (board: Board): BoardJob[] => [
  ...board.openNow.filter((job) => !isNotTaken(job)),
  ...board.today,
  ...board.closed,
];

/** A balance below zero is cash the tech holds for the business. */
function cashTechsHold(balances: Balance[]): { cents: Cents; techs: number } {
  const holding = balances.filter((row) => row.balanceCents < 0);
  const cents = holding.reduce((sum, row) => sum - row.balanceCents, 0) as Cents;
  return { cents, techs: holding.length };
}

export function dashboardStats(board: Board, balances: Balance[] | null): DashboardStats {
  const waiting = needsAttention(board);
  return {
    revenueCents: board.revenueCents as Cents,
    jobs: {
      total: board.openNow.length + board.today.length + board.closed.length,
      done: board.closed.filter((job) => job.status === "done").length,
      moving: board.openNow.length - waiting.length,
      waiting: waiting.length,
    },
    unassigned: { count: waiting.length, oldestSince: waiting[0]?.since ?? null },
    cash: balances ? cashTechsHold(balances) : null,
  };
}

/** No job today and no tech holding cash: the Empty frame. */
export const isEmptyDashboard = (board: Board, balances: Balance[] | null): boolean =>
  board.openNow.length + board.today.length + board.closed.length === 0 &&
  (balances === null || cashTechsHold(balances).techs === 0);

/** "4 min" under an hour, "1 h 5 min" after, never below zero (the browser's clock may be behind). */
export function elapsedText(since: string, now: Date): string {
  const total = Math.max(0, Math.floor((now.getTime() - Date.parse(since)) / 60_000));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours === 0
    ? t("dashboard.minutes", { minutes })
    : t("dashboard.hours", { hours, minutes });
}

/** The board's own day ("Tue, Dec 15, 2026"), never the browser's. `day` is already the business day. */
export const businessDayText = (board: Board): string =>
  formatDate(`${board.day}T12:00:00Z`, {
    locale: DEFAULT_LOCALE,
    timeZone: "UTC",
    show: "weekdayDate",
  });

/** The board's business (now shared with the calendar in features/ui). */
export const dashboardBusiness = viewAllBusiness;

/**
 * The new owner home (B286): the Empty frame, no job at all (a search that answered, never a
 * pending or failed one) and the New job drawer works in this same business.
 */
export const isNewOwnerHome = (input: {
  state: DashboardState;
  businesses: BusinessActions;
  businessId: string | null;
  anyJob: boolean | undefined;
}): boolean =>
  input.state === "empty" &&
  input.anyJob === false &&
  canCreateHere(input.businesses, input.businessId);

/** The dashboard's business is the one the New job drawer uses (first with `job.create`). */
export const canCreateHere = (businesses: BusinessActions, businessId: string | null): boolean =>
  businessId !== null && firstBusinessWith(businesses, ["job.create"]) === businessId;

/** Cash techs hold shows only to those who see every balance in this business. */
export const seesAllBalances = (businesses: BusinessActions, businessId: string): boolean =>
  businesses[businessId]?.includes("balance.view_all") ?? false;

/** How often the board asks again while it shows: under 5 s (v0 acceptance F3, "live"). */
export const DASHBOARD_REFRESH_MS = 4000;

export const lostAccess = (errorCode: string | null) =>
  errorCode === "not_found" || errorCode === "permission_denied";

/** Ask again only while the tab is visible and access is not gone. */
export const refreshEvery = (view: {
  visible: boolean;
  errorCode: string | null;
}): number | false => (view.visible && !lostAccess(view.errorCode) ? DASHBOARD_REFRESH_MS : false);

/** The page's states: the shared ones, a held board after a failed reload, and no business. */
export type DashboardState = PageState | "stale" | "no_access";

/**
 * Which state the dashboard shows. A failed reload keeps the board read before (offline banner
 * for no connection, stale banner for any other failure), unless access is gone (removed from
 * the business, or the permission taken away): then the held board goes too.
 */
export function dashboardState(query: QueryView): DashboardState {
  if (lostAccess(query.errorCode)) return "error";
  const state = pageState(query);
  return state === "error" && query.hasData ? "stale" : state;
}

/** What the cash card shows: hidden without `balance.view_all`, else the balances or why not. */
export type CashView =
  | { show: "hidden" }
  | { show: "loading" }
  | { show: "failed"; errorCode: string }
  | { show: "ready"; balances: Balance[] };

export function cashView(
  asked: boolean,
  query: { isPending: boolean; data: Balance[] | undefined; errorCode: string | null },
): CashView {
  if (!asked || lostAccess(query.errorCode)) return { show: "hidden" };
  // A failed reload keeps the held balances, like the board under its banner.
  if (query.data !== undefined) return { show: "ready", balances: query.data };
  if (query.errorCode !== null) return { show: "failed", errorCode: query.errorCode };
  return query.isPending ? { show: "loading" } : { show: "hidden" };
}

/**
 * The whole page's state from the board and the cash card. The Empty frame waits for balances,
 * so it never shows while a tech may hold cash, and a failed cash card is not "no activity".
 */
export function dashboardView(input: {
  businessId: string | null;
  board: { isPending: boolean; data: Board | undefined; errorCode: string | null };
  cash: CashView;
  online: boolean;
}): DashboardState {
  // Reached only in a race with AuthGate (no `job.view_all` goes to the phone app page first).
  if (input.businessId === null) return "no_access";
  const { board, cash } = input;
  const cashWaits = cash.show === "loading";
  const hasData = board.data !== undefined && !cashWaits;
  return dashboardState({
    isPending: board.isPending || cashWaits,
    hasData,
    isEmpty:
      hasData &&
      cash.show !== "failed" &&
      isEmptyDashboard(board.data as Board, cash.show === "ready" ? cash.balances : null),
    errorCode: board.errorCode,
    online: input.online,
  });
}

/** Kept here for the dashboard's own callers; lives in features/ui with useNow. */
export { msToNextMinute };
