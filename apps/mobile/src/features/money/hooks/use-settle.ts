// Settling in one business (B89, B381): one desk (../settle.ts) per page, with the app's call, keys,
// reads and haptic.

import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useReducer, useState } from "react";
import { api } from "../../auth";
import { ledgerLinesKey } from "../ledger-lines";
import { balancesKey } from "../owner-balances";
import { settleDesk } from "../settle";

export function useSettle(businessId: string) {
  const queryClient = useQueryClient();
  const [, show] = useReducer((count: number) => count + 1, 0);
  const [desk] = useState(() =>
    settleDesk({
      businessId,
      call: (route, input) => api.call(route, input),
      newKey: randomUUID,
      reload: async (techId) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: balancesKey(businessId) }),
          queryClient.invalidateQueries({ queryKey: ledgerLinesKey(businessId, techId) }),
        ]);
      },
      haptic,
      onChange: show,
    }),
  );
  return { ...desk.state(), open: desk.open, cancel: desk.cancel, confirm: desk.confirm };
}
