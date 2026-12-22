import type { UseBaseQueryResult } from "@tanstack/react-query";

/**
 * A read has ended since the page opened, and none runs or waits. Not `!isFetching`: that is also
 * true while a read is paused (offline, or the tab hidden before a retry) and old data still shows.
 */
export const readEnded = (
  query: Pick<UseBaseQueryResult, "fetchStatus" | "isFetchedAfterMount">,
): boolean => query.fetchStatus === "idle" && query.isFetchedAfterMount;
