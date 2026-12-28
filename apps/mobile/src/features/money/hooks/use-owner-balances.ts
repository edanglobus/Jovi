// One business's balances by tech, for the owner (F5, B89). Read again each time the screen
// shows, so a close or a settlement is there at once. A failed reload keeps the last list, but nothing
// is settled from it (B711). A refusal is the answer, so it takes the names and amounts away (B731).
import { codeOf, isRefused, orRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { api, useOffline, useSignedIn, valueOrThrow } from "../../auth";
import { useBusinessTimeZone } from "../../shell";
import { askBalances, balancesKey, balancesView } from "../owner-balances";
import { savedView } from "../saved";

export function useOwnerBalances(businessId: string, actions: readonly string[]) {
  const offline = useOffline();
  const me = useSignedIn()?.userId;
  const timeZone = useBusinessTimeZone(businessId);
  const query = useQuery({
    queryKey: balancesKey(businessId),
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(await askBalances((route, input) => api.call(route, input), businessId))
            .balances,
      ),
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  // An error without a code is a failed read too.
  const errorCode = query.error ? (codeOf(query.error) ?? "internal_error") : null;
  const view = balancesView({
    balances: query.data,
    isPending: query.isPending,
    errorCode,
    look: { actions, timeZone, me },
  });
  const balances = isRefused(query.data) ? undefined : query.data;
  const { saved, canSend } =
    balances === undefined
      ? { saved: null, canSend: false }
      : savedView({ errorCode, dataUpdatedAt: query.dataUpdatedAt }, offline, {
          timeZone,
          now: new Date(),
        });
  return { query, balances, view, saved, canSend };
}
