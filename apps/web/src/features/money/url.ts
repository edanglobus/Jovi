// The /money URL's search (B346): what Today's buttons open. It only opens what a press on the page
// opens; nothing is sent.
import { isUuid } from "@jovi/shared";

export type MoneySearch = {
  /** The business the link was made for; Money showing another one opens nothing. */
  business?: string;
  /** The tech whose balance opens (B670). */
  tech?: string;
  /** The tech whose Settle up confirm step opens. */
  settle?: string;
  /** Opens the questions drawer. */
  questions?: "open";
};

export function moneySearch(search: Record<string, unknown>): MoneySearch {
  const { business, settle, tech } = search;
  const named = typeof business === "string" && isUuid(business);
  // A broken business is not "no business": the link may be for another one, so it opens nothing.
  if (business !== undefined && !named) return {};
  return {
    ...(named && { business }),
    ...(typeof tech === "string" && isUuid(tech) && { tech }),
    ...(typeof settle === "string" && isUuid(settle) && { settle }),
    ...(search.questions === "open" && { questions: "open" as const }),
  };
}

/** The link opens one tech, not the questions. */
export const opensTech = (search: MoneySearch | undefined): boolean =>
  (search?.settle ?? search?.tech) !== undefined;

export const moneyQuestionsHref = (businessId: string): string =>
  `/money?questions=open&business=${businessId}`;
export const moneySettleHref = (businessId: string, techId: string): string =>
  `/money?settle=${techId}&business=${businessId}`;
/** One tech's balance with every open line. */
export const moneyTechHref = (businessId: string, techId: string): string =>
  `/money?tech=${techId}&business=${businessId}`;
export const JOBS_TO_SETTLE_HREF = "/money/to-settle";
