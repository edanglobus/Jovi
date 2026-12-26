// Which state a page shows for its query (01 Loading, Empty, Error, Offline frames).
// Plain so it is tested without a browser.
import { isGoneCode } from "@jovi/shared";

export type PageState = "loading" | "empty" | "error" | "offline" | "ready";

export type QueryView = {
  isPending: boolean;
  hasData: boolean;
  isEmpty: boolean;
  errorCode: string | null;
  online: boolean;
};

/** Offline wins: the API is unreachable or the browser has no connection. */
export function pageState(query: QueryView): PageState {
  if (!query.online || query.errorCode === "service_unavailable") return "offline";
  if (query.errorCode !== null) return "error";
  if (query.isPending && !query.hasData) return "loading";
  if (query.isEmpty) return "empty";
  return "ready";
}

/** Data already loaded keeps showing, under the offline banner when offline. */
export const showsData = (query: QueryView): boolean => query.hasData && !query.isEmpty;

/** Which state a page that holds its rows shows: a failed reload keeps them ("stale"), a refusal never does. */
export function heldState(query: QueryView): PageState | "stale" {
  if (isGoneCode(query.errorCode)) return "error";
  const state = pageState(query);
  return state === "error" && query.hasData ? "stale" : state;
}
