// The owner's board on Today (F7). The API picks the lists by the business day; this only splits
// them for the design, counts minutes and decides when to ask again.
// Spec: agent-os/specs/2026-12-14-1720-owner-board
import type { Board, BoardJob, BusinessActions } from "@jovi/shared";

/** Businesses whose board shows: where the person sees every job, sorted so boards keep their place. */
export const boardBusinesses = (businesses: BusinessActions): string[] =>
  Object.entries(businesses)
    .filter(([, actions]) => actions.includes("job.view_all"))
    .map(([id]) => id)
    .sort();

const notTaken = new Set<BoardJob["status"]>(["new", "offered"]);

/** Design order: needs you (no tech yet), in progress, later today, closed today. */
export function boardSections(board: Board) {
  return {
    needsYou: board.openNow.filter((job) => notTaken.has(job.status)),
    inProgress: board.openNow.filter((job) => !notTaken.has(job.status)),
    later: board.today,
    closed: board.closed,
  };
}

export const isEmptyBoard = (board: Board): boolean =>
  board.openNow.length + board.today.length + board.closed.length === 0;

/** Time since `since`, whole minutes, never below zero (the phone's clock may be behind). */
export function elapsed(since: string, now: Date): { hours: number; minutes: number } {
  const total = Math.max(0, Math.floor((now.getTime() - Date.parse(since)) / 60_000));
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

/** How often the board asks again while it shows: under 5 s (backlog B20, "live"). */
export const BOARD_REFRESH_MS = 4000;

/** Ask again only while Today is on screen and the app is in front. */
export const refreshEvery = (view: { appActive: boolean; focused: boolean }): number | false =>
  view.appActive && view.focused ? BOARD_REFRESH_MS : false;

export type BoardState = "loading" | "offline" | "failed" | "ready";

/**
 * Which state a board shows. A failed reload keeps the last board read, unless access is gone
 * (removed from the business, or the permission taken away): then the held board goes too.
 */
export function boardState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): BoardState {
  if (query.errorCode === "not_found" || query.errorCode === "permission_denied") return "failed";
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}
