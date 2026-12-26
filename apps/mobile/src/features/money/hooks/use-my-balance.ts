// The person's own balance in one business (F5). Read again each time the Money tab shows, so
// a close or a settlement is there at once.
import { listBalances, orRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { myBalance } from "../balance";

export function useMyBalance(businessId: string, userId: string) {
  const query = useQuery({
    queryKey: ["myBalance", businessId, userId],
    // A refusal is the answer, so it takes the amount away (B731).
    queryFn: () =>
      orRefused(async () =>
        myBalance(
          valueOrThrow(await api.call(listBalances, { query: { businessId } })).balances,
          userId,
        ),
      ),
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  return { query, errorCode };
}
