// The jobs to settle of one business (B670). Read again each time the screen shows, as the balances.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { api } from "../../auth";
import { jobsToSettleKey, readJobsToSettle } from "../jobs-to-settle";

export function useJobsToSettle(businessId: string) {
  const query = useQuery({
    queryKey: jobsToSettleKey(businessId),
    queryFn: () => readJobsToSettle((route, input) => api.call(route, input), businessId),
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  return { query, errorCode: query.error ? (codeOf(query.error) ?? "internal_error") : null };
}
