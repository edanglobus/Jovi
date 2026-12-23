// The owner's board on Today (F7). The API picks the lists by the business day; this only splits
// them for the design, counts minutes and decides when to ask again.
// Spec: agent-os/specs/2026-12-14-1720-owner-board
import { type Board, type BoardJob, type BusinessActions, statusWord } from "@jovi/shared";
import { personName, t } from "../../i18n";

/** Which list a board job is drawn in. */
export type RowKind = "needsYou" | "inProgress" | "later" | "closed";

/** Businesses whose board shows: where the person sees every job, sorted so boards keep their place. */
export const boardBusinesses = (businesses: BusinessActions): string[] =>
  Object.entries(businesses)
    .filter(([, actions]) => actions.includes("job.view_all"))
    .map(([id]) => id)
    .sort();

const notTaken = new Set<BoardJob["status"]>(["new", "offered"]);

/** Design order: needs you (needs a tech), with a tech, later today, closed today. */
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

/** "4 min" under an hour, "1 h 5 min" after. */
export function elapsedText(since: string, now: Date): string {
  const { hours, minutes } = elapsed(since, now);
  return hours === 0 ? t("board.minutes", { minutes }) : t("board.hours", { hours, minutes });
}

/** How often the board asks again while it shows: under 5 s (backlog B20, "live"). */
export const BOARD_REFRESH_MS = 4000;

export const lostAccess = (errorCode: string | null) =>
  errorCode === "not_found" || errorCode === "permission_denied";

/** Ask again only while Today is on screen, the app is in front and access is not gone. */
export const refreshEvery = (view: {
  appActive: boolean;
  focused: boolean;
  errorCode: string | null;
}): number | false =>
  view.appActive && view.focused && !lostAccess(view.errorCode) ? BOARD_REFRESH_MS : false;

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
  if (lostAccess(query.errorCode)) return "failed";
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}

// Who is unavailable (B149): a mark on With a tech rows, asked with the board.
// Spec: agent-os/specs/2026-12-15-0800-unavailable-mark

/** No list (failed, offline, not yet read) = no marks; the board never shows its error. */
export const unavailableIdsOf = (list: { techIds: string[] } | undefined): string[] =>
  list?.techIds ?? [];

/** The list is asked on the board's schedule and stops with it. */
export const unavailableRefreshEvery = (view: {
  appActive: boolean;
  focused: boolean;
  boardErrorCode: string | null;
}): number | false =>
  refreshEvery({
    appActive: view.appActive,
    focused: view.focused,
    errorCode: view.boardErrorCode,
  });

/** Read aloud: two cards can have one job type, so the number tells their buttons apart. */
export const assignLabel = ({ number, jobType }: BoardJob): string =>
  t("whoTakesIt.assignJob", { job: t("whoTakesIt.jobTitle", { number, type: jobType.name }) });

/** "Dani · On the way", plus " · Unavailable" when the tech turned new offers off. */
export function inProgressDetail(job: BoardJob, unavailableIds: readonly string[]): string {
  const words = {
    tech: job.techId ? personName(job.techName) : t("board.someone"),
    status: t(`status.${statusWord(job.status)}`),
  };
  const unavailable = job.techId != null && unavailableIds.includes(job.techId);
  return t(unavailable ? "board.techUnavailable" : "board.techStatus", words);
}
