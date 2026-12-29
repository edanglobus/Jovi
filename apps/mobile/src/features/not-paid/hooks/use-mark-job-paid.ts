// What is typed in Mark paid (B933), and its send: one key for one answer, so a second try never pays twice.
import {
  actionKeys,
  codeOf,
  type MarkPaidBody,
  markJobPaid,
  missingForPaid,
  type PaidDraft,
  paidBody,
  startPaid,
  valueOrThrow,
} from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { failure, type UnpaidJob } from "../mark-paid";

/** What the list says once the sheet has closed. */
export type PaidNote = { text: string; isError: boolean };

type Input = {
  businessId: string;
  job: UnpaidJob;
  asksWho: boolean;
  onClose: (note: PaidNote | null) => void;
};

export function useMarkJobPaid({ businessId, job, asksWho, onClose }: Input) {
  const client = useQueryClient();
  const [keys] = useState(() => actionKeys(randomUUID));
  const [draft, setDraft] = useState<PaidDraft>(() => startPaid(job.notPaid));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [asksParts, setAsksParts] = useState(false);
  // A second press before the next draw must not send twice.
  const running = useRef(false);
  // The list was refused: a late answer must not close the sheet opened after it.
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const bodyOf = (from: PaidDraft) => paidBody(businessId, from, { who: asksWho });
  const body = bodyOf(draft);

  /** What the list says; null: the sheet stays open and says why. */
  async function send(full: MarkPaidBody): Promise<PaidNote | null> {
    try {
      await keys.withKey(full, async (idempotencyKey) =>
        valueOrThrow(
          await api.call(markJobPaid, { params: { jobId: job.id }, body: full, idempotencyKey }),
        ),
      );
      haptic("success");
      return { text: t("notPaid.done"), isError: false };
    } catch (error) {
      const code = codeOf(error);
      if (code === "parts_above_amount_not_confirmed") {
        setAsksParts(true);
        return null;
      }
      const { text, isOver } = failure(code);
      if (isOver) return { text, isError: true };
      setProblem(text);
      return null;
    }
  }

  async function press(confirmPartsAboveAmount: boolean, from = draft) {
    const full = bodyOf(from);
    if (full === null || running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    setAsksParts(false);
    const note = await send({ ...full, confirmPartsAboveAmount });
    running.current = false;
    setBusy(false);
    if (note && isShown.current) onClose(note);
    // The job, the lists, the balances and the numbers all show this money. A failed try may have landed.
    void client.invalidateQueries();
  }

  return {
    draft,
    change: (next: (draft: PaidDraft) => PaidDraft) => {
      setProblem(null);
      setAsksParts(false);
      setDraft(next);
    },
    busy,
    problem,
    asksParts,
    missing: missingForPaid(draft),
    canSend: body !== null && !busy,
    onSend: () => void press(false),
    /** An answer that is sent at once. */
    onAnswer: (next: PaidDraft) => {
      setDraft(next);
      void press(false, next);
    },
    onSendAnyway: () => void press(true),
    onKeepTyping: () => setAsksParts(false),
    // An answer on its way decides what shows.
    onCancel: () => {
      if (!running.current) onClose(null);
    },
  };
}
