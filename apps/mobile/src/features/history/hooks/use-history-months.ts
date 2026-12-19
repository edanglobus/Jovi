// The months archive: History's list and Month detail's settlement subtitle read the same query.
import { listHistoryMonths } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../../i18n";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { archiveSections, archiveState, monthDetailSubtitle } from "../archive";

const useMonthsQuery = (businessId: string) =>
  useQuery({
    queryKey: ["historyMonths", businessId],
    queryFn: async () => valueOrThrow(await api.call(listHistoryMonths, { query: { businessId } })),
  });

export function useHistoryMonths(businessId: string) {
  const months = useMonthsQuery(businessId);
  return {
    sections: months.data ? archiveSections(months.data) : [],
    state: archiveState({
      isPending: months.isPending,
      data: months.data,
      errorCode: months.error instanceof ApiFailure ? months.error.code : null,
      offline: isOffline(months.error),
    }),
    retry: () => void months.refetch(),
  };
}

/** Month detail's subtitle; the plain one until the month's settlement state is known. */
export function useMonthSubtitle(businessId: string, month: string | undefined): string {
  const months = useMonthsQuery(businessId);
  const found = months.data?.months.find((m) => m.month === month);
  return found ? monthDetailSubtitle(found.settlement) : t("history.subtitle");
}
