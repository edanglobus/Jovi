// Which state Today shows and when it asks again. What it shows, in words: today.ts.
// Specs: agent-os/specs/2026-12-14-2300-web-dashboard, 2026-12-22-2001-web-today-v4
import { type Board, type BusinessActions, type Calendar, isGoneCode } from "@jovi/shared";
import { t } from "../../i18n";
import {
  firstBusinessWith,
  heldState,
  msToNextMinute,
  type PageState,
  type QueryView,
  viewAllBusiness,
} from "../ui";

/** Nothing today, nothing waiting, no unpaid invoice and no tech owing: maybe a business with no job at all (B286). */
export const isEmptyDashboard = (board: Board): boolean =>
  board.openNow.length + board.today.length + board.closed.length + board.needsYouCount === 0 &&
  board.unpaid === null &&
  (board.totals.techsOweCents ?? 0) === 0;

/** "4 min" under an hour, "1 h 5 min" after, never below zero (the browser's clock may be behind). */
export function elapsedText(since: string, now: Date): string {
  const total = Math.max(0, Math.floor((now.getTime() - Date.parse(since)) / 60_000));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours === 0
    ? t("dashboard.minutes", { minutes })
    : t("dashboard.hours", { hours, minutes });
}

/** The board's business (now shared with the calendar in features/ui). */
export const dashboardBusiness = viewAllBusiness;

/**
 * The new owner home (B286): an empty board, no job at all (a search that answered, never a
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

/** How often the board asks again while it shows: under 5 s (v0 acceptance F3, "live"). */
export const DASHBOARD_REFRESH_MS = 4000;

/** Ask again only while the tab is visible and access is not gone. */
export const refreshEvery = (view: {
  visible: boolean;
  errorCode: string | null;
}): number | false => (view.visible && !isGoneCode(view.errorCode) ? DASHBOARD_REFRESH_MS : false);

/** The page's states: the shared ones, a held board after a failed reload, and no business. */
export type DashboardState = PageState | "stale" | "no_access";

/**
 * Which state the dashboard shows. A failed reload keeps the board read before (offline banner
 * for no connection, stale banner for any other failure), unless access is gone (removed from
 * the business, or the permission taken away): then the held board goes too.
 */
export const dashboardState = (query: QueryView): DashboardState => heldState(query);

/** The whole page's state from the board's read; no business first. */
export function dashboardView(input: {
  businessId: string | null;
  board: { isPending: boolean; data: Board | undefined; errorCode: string | null };
  online: boolean;
}): DashboardState {
  // Reached only in a race with AuthGate (no `job.view_all` goes to the phone app page first).
  if (input.businessId === null) return "no_access";
  const { isPending, data, errorCode } = input.board;
  return dashboardState({
    isPending,
    hasData: data !== undefined,
    isEmpty: data !== undefined && isEmptyDashboard(data),
    errorCode,
    online: input.online,
  });
}

/** Today's schedule card: a failed read is said there only; a failed reload keeps the held day. */
export type ScheduleView =
  | { show: "loading" }
  | { show: "failed" }
  /** `stale`: the last reload failed. */
  | { show: "ready"; calendar: Calendar; stale: boolean };

export function scheduleView(query: {
  data: Calendar | undefined;
  errorCode: string | null;
}): ScheduleView {
  if (query.data && !isGoneCode(query.errorCode)) {
    return { show: "ready", calendar: query.data, stale: query.errorCode !== null };
  }
  return { show: query.errorCode === null ? "loading" : "failed" };
}

/** The banner over the page: a held schedule that couldn't reload counts as stale too. */
export const bannerState = (state: DashboardState, schedule: ScheduleView): DashboardState =>
  (state === "ready" || state === "empty") && schedule.show === "ready" && schedule.stale
    ? "stale"
    : state;

/**
 * The day's jobs for the street behind the title (B673): still to do, and done or canceled. Null while
 * they are not known, and by a banner: the mascot never stands beside an error.
 */
export function streetJobs(
  board: Board,
  state: DashboardState,
  schedule: ScheduleView,
): { left: number; closed: number } | null {
  const shown = bannerState(state, schedule);
  if (shown !== "ready" && shown !== "empty") return null;
  const left = board.openNow.length + board.today.length;
  return { left, closed: board.closed.length };
}

/** Kept here for the dashboard's own callers; lives in features/ui with useNow. */
export { msToNextMinute };
