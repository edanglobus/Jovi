// The months archive: History's list and Month detail's settlement subtitle read the same query.
import { codeOf, isRefused, listHistoryMonths, orRefused, unlessRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { api, isOffline, valueOrThrow } from "../../auth";
import { listStaleTime } from "../../shell";
import { archiveSections, archiveState, monthDetailSubtitle, settleUpCard } from "../archive";

const useMonthsQuery = (businessId: string) =>
  useQuery({
    queryKey: ["historyMonths", businessId],
    // A refusal is the answer, so it takes every amount away (B743).
    queryFn: () =>
      orRefused(async () =>
        valueOrThrow(await api.call(listHistoryMonths, { query: { businessId } })),
      ),
    staleTime: listStaleTime,
  });

/** canChangeDay: the token gives business.manage here (display only), for the settle-up card. */
export function useHistoryMonths(businessId: string, canChangeDay: boolean) {
  const months = useMonthsQuery(businessId);
  const data = unlessRefused(months.data);
  const state = archiveState({
    isPending: months.isPending,
    data,
    errorCode: isRefused(months.data) ? months.data.refused : codeOf(months.error),
    offline: isOffline(months.error),
  });
  return {
    sections: data ? archiveSections(data) : [],
    state,
    settleUp: settleUpCard({ data, state, canChangeDay }),
    retry: () => void months.refetch(),
  };
}

/** Month detail's subtitle; the plain one until the month's settlement state is known. */
export function useMonthSubtitle(businessId: string, month: string | undefined): string {
  const months = useMonthsQuery(businessId);
  const found = unlessRefused(months.data)?.months.find((m) => m.month === month);
  return found ? monthDetailSubtitle(found.settlement) : t("history.subtitle");
}
