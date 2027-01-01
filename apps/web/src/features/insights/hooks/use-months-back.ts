// The same read as History, for Money's Look back.
import { businessClock } from "@jovi/shared";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readHistoryMonths } from "../api";
import { archiveEmpty } from "../archive";
import { insightsState } from "../insights";
import { monthsBack } from "../months-back";
import { useRead } from "./use-read";

export function useMonthsBack() {
  const businessId = viewAllBusiness(useBusinesses(), "analytics.view_all");
  const online = useOnline();
  const query = useRead({
    queryKey: ["insights", "history", businessId],
    queryFn: () => readHistoryMonths({ businessId: businessId as string }),
    enabled: businessId !== null,
  });
  const answer = query.data;
  const isEmpty = answer !== undefined && archiveEmpty(answer.months);
  return {
    state: insightsState(businessId, { ...query, isEmpty, online }),
    isEmpty,
    years: answer
      ? monthsBack(answer.months, businessClock(new Date(), answer.timeZone).day.slice(0, 7))
      : null,
    onRetry: query.refetch,
  };
}
