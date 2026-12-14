// Which state a tech job screen shows. "gone" is checked before data: a refetch that answers
// 404 keeps the old data in TanStack Query, and the customer's details must not stay (8.6).

export type ScreenState = "loading" | "offline" | "failed" | "gone" | "ready";

/** `errorCode`: the failed call's API error code (ApiFailure), null when it did not fail so. */
export function screenState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): ScreenState {
  // Lost access the other way too: disabled, or the permission taken away (403).
  if (query.errorCode === "not_found" || query.errorCode === "permission_denied") return "gone";
  // Other failures (offline, 500) keep showing held data: the job may still be the tech's.
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}
