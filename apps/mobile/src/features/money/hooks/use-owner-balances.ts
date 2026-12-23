// One business's balances by tech, for the owner (F5, B89). Read again each time the screen
// shows, so a close or a settlement is there at once. A failed reload keeps the last list.
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { useBusinessTimeZone } from "../../shell";
import { askBalances, balancesKey, balancesView } from "../owner-balances";

export function useOwnerBalances(businessId: string, actions: readonly string[]) {
  const timeZone = useBusinessTimeZone(businessId);
  const query = useQuery({
    queryKey: balancesKey(businessId),
    queryFn: async () =>
      valueOrThrow(await askBalances((route, input) => api.call(route, input), businessId))
        .balances,
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const view = balancesView({
    balances: query.data,
    isPending: query.isPending,
    errorCode,
    look: { actions, timeZone },
  });
  return { query, view };
}
