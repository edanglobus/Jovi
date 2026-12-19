// Close week for one tech (B102): opens the confirm step, sends closeSettlement with one key per
// step, then reads the business's money again. The words and rules live in ../settle.ts.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../../api";
import { moneyKey } from "../api";
import { settleFlow } from "../settle";

type Step = {
  techId: string;
  flow: ReturnType<typeof settleFlow>;
  /** The failure words; the step and its key stay for Try again. */
  failed: string | null;
};

/** What the tech drawer shows of Close week. */
export type SettleView = {
  /** The tech whose confirm step is open, else null. */
  confirming: string | null;
  failed: string | null;
  sending: boolean;
  /** "Already settled" after a 409, for that tech. */
  note: { techId: string; text: string } | null;
  open: (techId: string) => void;
  cancel: () => void;
  confirm: () => void;
  reset: () => void;
};

export function useSettle(businessId: string | null): SettleView {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step | null>(null);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<SettleView["note"]>(null);

  const reset = () => {
    setStep(null);
    setNote(null);
  };

  const open = (techId: string) => {
    if (businessId === null) return;
    setNote(null);
    setStep({
      techId,
      failed: null,
      flow: settleFlow({
        businessId,
        techId,
        call: (route, input) => getApi().call(route, input),
        newKey: () => crypto.randomUUID(),
        // Balances, that tech's lines and the history all sit under the business's money key.
        reload: () => queryClient.invalidateQueries({ queryKey: moneyKey(businessId) }),
      }),
    });
  };

  const confirm = async () => {
    if (!step || sending) return;
    setSending(true);
    try {
      const outcome = await step.flow.confirm();
      if (outcome.kind === "failed") {
        setStep({ ...step, failed: outcome.text });
        return;
      }
      setStep(null);
      if (outcome.kind === "already_settled") setNote({ techId: step.techId, text: outcome.text });
    } finally {
      // A throw (e.g. in the reload) must not leave Confirm stuck on sending.
      setSending(false);
    }
  };

  return {
    confirming: step?.techId ?? null,
    failed: step?.failed ?? null,
    sending,
    note,
    open,
    cancel: () => setStep(null),
    confirm: () => {
      void confirm();
    },
    reset,
  };
}
