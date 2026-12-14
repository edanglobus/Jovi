// Which state a tech job screen shows. "gone" is checked before data: a refetch that answers
// 404 keeps the old data in TanStack Query, and the customer's details must not stay (8.6).

export type ScreenState = "loading" | "offline" | "failed" | "gone" | "ready";

/** `errorCode`: the failed call's API error code (ApiFailure), null when it did not fail so. */
export function screenState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): ScreenState {
  if (query.errorCode === "not_found") return "gone";
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}
