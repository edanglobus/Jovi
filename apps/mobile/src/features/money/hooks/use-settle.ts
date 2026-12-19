// Close week for one tech (B89): opens the dialog, sends closeSettlement with one key per dialog,
// then reads balances and lines again. The words and rules live in ../settle.ts.
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { api } from "../../auth";
import { ledgerLinesKey } from "../ledger-lines";
import { balancesKey } from "../owner-balances";
import { type SettleOutcome, settleFlow } from "../settle";

type Flow = ReturnType<typeof settleFlow>;

export function useSettle(businessId: string, techId: string) {
  const queryClient = useQueryClient();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<SettleOutcome | null>(null);

  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: balancesKey(businessId) }),
      queryClient.invalidateQueries({ queryKey: ledgerLinesKey(businessId, techId) }),
    ]);
  };

  const open = () => {
    setOutcome(null);
    setFlow(
      settleFlow({
        businessId,
        techId,
        call: (route, input) => api.call(route, input),
        newKey: randomUUID,
        reload,
      }),
    );
  };

  const cancel = () => {
    flow?.cancel();
    setFlow(null);
  };

  const confirm = async () => {
    if (!flow || sending) return;
    setSending(true);
    try {
      const result = await flow.confirm();
      setOutcome(result);
      // Settled closes the dialog; a failure keeps it (and its key) for Try again.
      if (result.kind !== "failed") setFlow(null);
    } finally {
      // A throw (e.g. in the reload) must not leave Confirm stuck on sending.
      setSending(false);
    }
  };

  return { isOpen: flow !== null, sending, outcome, open, cancel, confirm };
}
