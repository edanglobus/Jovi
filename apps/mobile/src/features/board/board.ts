// The owner's board on Today (F7): whose boards show, when to ask again, and the state of each. Its
// words are in needs-you.ts and techs.ts.
// Spec: agent-os/specs/2026-12-14-1720-owner-board
import type { BusinessActions } from "@jovi/shared";
import { seesAll } from "../job-words";

/** Businesses whose board shows: where the person sees every job, sorted so boards keep their place. */
export const boardBusinesses = (businesses: BusinessActions): string[] =>
  Object.entries(businesses)
    .filter(([, actions]) => seesAll(actions))
    .map(([id]) => id)
    .sort();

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
