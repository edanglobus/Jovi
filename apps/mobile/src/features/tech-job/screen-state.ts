// Which state a tech job screen shows. "gone" is checked before data: a refetch that answers
// 404 keeps the old data in TanStack Query, and the customer's details must not stay (8.6).

export type ScreenState = "loading" | "offline" | "failed" | "gone" | "ready";

/**
 * The API says this person has no such record: it is gone, or their access is (disabled, removed,
 * the permission taken away). no_business: removed from their only one, with a newer token.
 */
export const isGoneCode = (code: string | null): boolean =>
  code === "not_found" || code === "permission_denied" || code === "no_business";

/** `errorCode`: the failed call's API error code (ApiFailure), null when it did not fail so. */
export function screenState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): ScreenState {
  if (isGoneCode(query.errorCode)) return "gone";
  // Other failures (offline, 500) keep showing held data: the job may still be the tech's.
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}
