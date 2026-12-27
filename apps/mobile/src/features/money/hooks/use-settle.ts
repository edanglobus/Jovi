// Settling in one business (B89, B381): the person's one desk for it (../settle-desks.ts), with the
// app's call, keys, reads and haptic. Money stays under a tech's balance screen, so only the screen
// in front shows the dialog, and leaving that screen closes it.

import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useFocusEffect, useIsFocused } from "expo-router";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api, sessionStore } from "../../auth";
import { jobsToSettleKey } from "../jobs-to-settle";
import { ledgerLinesKey } from "../ledger-lines";
import { balancesKey } from "../owner-balances";
import { settleDesk } from "../settle";
import { settleDesks } from "../settle-desks";

const desks = settleDesks(sessionStore);

/**
 * With `techId` (their balance screen), the note is only about that tech. `isRefused`: the balances
 * were refused, so the check and the note go at once and don't come back with them.
 */
export function useSettle(ask: {
  userId: string;
  businessId: string;
  techId?: string;
  isRefused?: boolean;
}) {
  const { businessId, techId: noteAbout, isRefused = false } = ask;
  const queryClient = useQueryClient();
  const focused = useIsFocused();
  const desk = desks.find(ask, (onChange) =>
    settleDesk({
      businessId,
      call: (route, input) => api.call(route, input),
      newKey: randomUUID,
      reload: async (techId) => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: balancesKey(businessId) }),
          queryClient.invalidateQueries({ queryKey: ledgerLinesKey(businessId, techId) }),
          queryClient.invalidateQueries({ queryKey: jobsToSettleKey(businessId) }),
        ]);
      },
      haptic,
      onChange,
    }),
  );
  const { dialog, square, note } = useSyncExternalStore(desk.subscribe, desk.state);
  useFocusEffect(useCallback(() => () => desk.cancel(), [desk]));
  useEffect(() => {
    if (isRefused) desk.drop();
  }, [desk, isRefused]);
  return {
    businessId,
    dialog: focused && !isRefused ? dialog : null,
    square: focused && !isRefused ? square : null,
    note: isRefused ? null : noteAbout === undefined ? note : desk.noteFor(noteAbout),
    open: desk.open,
    cancel: desk.cancel,
    confirm: desk.confirm,
  };
}
