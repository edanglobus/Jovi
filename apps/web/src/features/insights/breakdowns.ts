// The state of a part of a page that has its own ask: the payroll (B235), the money cards (B463), the
// customers to call again (B465).
import { isGoneCode } from "@jovi/shared";

export type BreakdownsView = "none" | "loading" | "error" | "ready";

/** The part's state: only on a month with numbers shown. */
export function breakdownsView(
  page: string,
  query: { isPending: boolean; hasData: boolean; errorCode: string | null },
): BreakdownsView {
  if (page !== "ready" && page !== "stale" && page !== "offline") return "none";
  // Access gone: the held rows must not show.
  if (isGoneCode(query.errorCode)) return "error";
  if (query.hasData) return "ready";
  if (query.errorCode !== null) return "error";
  return "loading";
}
