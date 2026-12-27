// Close week for one tech (B102): opens the confirm step, sends closeSettlement with one key per
// step, then reads the business's money again. The words and rules live in ../settle.ts.
import type { Balance } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getApi } from "../../../api";
import { readSettledAgain } from "../api";
import { type SettleDialog, type SettleOutcome, settleFlow } from "../settle";

type Step = {
  businessId: string;
  techId: string;
  /** Holds the words, the amount and the key together, so a step put back is never mixed. */
  flow: ReturnType<typeof settleFlow>;
  /** The failure words; the step and its key stay for Try again. */
  failed: string | null;
};

/** `unsure`: no answer came, so it may be settled. */
type MissedSettle = { techId: string; unsure: boolean };

type State = {
  /** Whose money this is: an answer for another business changes nothing. */
  businessId: string | null;
  step: Step | null;
  note: SettleView["note"];
  /** The tech whose Confirm failed after the step was closed; the page's banner says so. */
  missed: MissedSettle | null;
};

/** What the tech drawer shows of Close week. */
export type SettleView = {
  /** The open confirm step: its tech and the words it opened with, else null. */
  confirming: { techId: string; words: SettleDialog } | null;
  failed: string | null;
  sending: boolean;
  /**
   * For that tech: "You and Dani are square" (`isSquare`), or "Already settled" or "The balance
   * changed" after a 409.
   */
  note: { techId: string; text: string; isSquare: boolean } | null;
  open: (tech: Pick<Balance, "techId" | "techName" | "balanceCents">) => void;
  cancel: () => void;
  confirm: () => void;
  reset: () => void;
};

/** The open steps after an answer to `sent`. Another tech's open step is never touched. */
function afterAnswer(now: State, sent: Step, outcome: SettleOutcome): State {
  if (now.businessId !== sent.businessId) return now;
  const isOpen = now.step?.techId === sent.techId;
  const missed = { techId: sent.techId, unsure: outcome.kind === "unsure" };
  if (outcome.kind === "failed" || outcome.kind === "unsure") {
    // `sent`, not a step opened again since: Try again must send the same key and amount.
    return isOpen ? { ...now, step: { ...sent, failed: outcome.text } } : { ...now, missed };
  }
  if (!isOpen) {
    // The owner left thinking it was settled, so a refusal is told like a failure.
    return outcome.kind === "balance_changed" ? { ...now, missed } : now;
  }
  const isSquare = outcome.kind === "settled";
  const text = isSquare ? sent.flow.words.square : outcome.text;
  const note = { techId: sent.techId, text, isSquare };
  return { ...now, step: null, note };
}

/** Owing again since, or refused: "square" goes, not hidden, so it can't come back. */
export function dropOldSquare(
  { note, reset }: Pick<SettleView, "note" | "reset">,
  isEven: (techId: string) => boolean,
): void {
  if (note?.isSquare && !isEven(note.techId)) reset();
}

export function useSettle(businessId: string | null): SettleView & {
  /** A failure no open step can show. */
  missed: MissedSettle | null;
  clearMissed: () => void;
} {
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ businessId, step: null, note: null, missed: null });
  const [sending, setSending] = useState(false);
  const { step, note, missed } = state;

  const reset = () =>
    setState((now) => ({
      businessId,
      step: null,
      note: null,
      missed: now.businessId === businessId ? now.missed : null,
    }));

  const open: SettleView["open"] = ({ techId, techName, balanceCents }) => {
    if (businessId === null) return;
    const opened: Step = {
      businessId,
      techId,
      failed: null,
      flow: settleFlow({
        businessId,
        techId,
        techName,
        balanceCents,
        call: (route, input) => getApi().call(route, input),
        newKey: () => crypto.randomUUID(),
        reload: () => readSettledAgain(queryClient, businessId),
      }),
    };
    setState((now) => ({
      businessId,
      step: opened,
      note: null,
      missed: now.missed?.techId === techId ? null : now.missed,
    }));
  };

  const confirm = async () => {
    if (!step || sending) return;
    setSending(true);
    try {
      const outcome = await step.flow.confirm();
      setState((now) => afterAnswer(now, step, outcome));
    } finally {
      // A throw (e.g. in the reload) must not leave Confirm stuck on sending.
      setSending(false);
    }
  };

  return {
    confirming: step ? { techId: step.techId, words: step.flow.words } : null,
    failed: step?.failed ?? null,
    sending,
    note,
    missed,
    clearMissed: () => setState((now) => ({ ...now, missed: null })),
    open,
    cancel: () => setState((now) => ({ ...now, step: null })),
    confirm: () => {
      void confirm();
    },
    reset,
  };
}
