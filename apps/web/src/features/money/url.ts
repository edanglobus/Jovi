// The /money URL's search (B346): what Today's buttons open. It only opens what a press on the page
// opens; nothing is sent.
import { isUuid } from "@jovi/shared";

export type MoneySearch = {
  /** The tech whose Settle up confirm step opens. */
  settle?: string;
  /** Opens the questions drawer. */
  questions?: "open";
};

export function moneySearch(search: Record<string, unknown>): MoneySearch {
  return {
    ...(typeof search.settle === "string" && isUuid(search.settle) && { settle: search.settle }),
    ...(search.questions === "open" && { questions: "open" as const }),
  };
}

export const MONEY_QUESTIONS_HREF = "/money?questions=open";
export const moneySettleHref = (techId: string): string => `/money?settle=${techId}`;
