// The state of a part of This month that has its own ask: the payroll card (B235).

export type BreakdownsView = "none" | "loading" | "error" | "ready";

// Access gone: the held rows must not show.
const GONE = new Set(["permission_denied", "not_found"]);

/** The part's state: only on a month with numbers shown. */
export function breakdownsView(
  page: string,
  query: { isPending: boolean; hasData: boolean; errorCode: string | null },
): BreakdownsView {
  if (page !== "ready" && page !== "stale" && page !== "offline") return "none";
  if (query.errorCode !== null && GONE.has(query.errorCode)) return "error";
  if (query.hasData) return "ready";
  if (query.errorCode !== null) return "error";
  return "loading";
}
