// The state of a part of a page that has its own ask: the payroll (B235), the money cards (B463), the
// customers to call again (B465).
import { codeOf } from "@jovi/shared";

export type BreakdownsView = "none" | "loading" | "error" | "ready";

// Access gone: the held rows must not show.
const GONE = new Set(["permission_denied", "not_found"]);

/** What a part's state needs of its query. */
export const readOf = (query: { isPending: boolean; data: unknown; error: unknown }) => ({
  isPending: query.isPending,
  hasData: query.data !== undefined,
  errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
});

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
