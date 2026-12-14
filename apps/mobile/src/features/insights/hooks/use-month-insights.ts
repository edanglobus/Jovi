// One month in numbers for one business, read again each time This month shows.
import { getMonthInsights } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { insightsQuery, insightsState } from "../insights";

export function useMonthInsights(businessId: string, month: string | null) {
  const query = useQuery({
    queryKey: ["monthInsights", businessId, month],
    queryFn: async () =>
      valueOrThrow(await api.call(getMonthInsights, { query: insightsQuery(businessId, month) })),
    // Keep the shown month while another loads, so the picker doesn't flash the loading state.
    placeholderData: (previous) => previous,
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const state = insightsState({
    isPending: query.isPending,
    data: query.data,
    errorCode,
    offline: isOffline(query.error),
  });
  return { query, state };
}
