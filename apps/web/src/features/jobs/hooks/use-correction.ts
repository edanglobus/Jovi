// The open job's correction (B240): the preview (saved money, then the split for the typed
// amount and the picked percent (B260), asked 250 ms after the last change), the typed amount,
// the reason (B259) and Save. One Idempotency-Key per amount, percent and reason, so Try again
// never corrects twice. A save reads every jobs query again.
import type { CorrectionPreview, JobListItem } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { codeOf } from "../../../api-failure";
import { SEARCH_DEBOUNCE_MS, stepPercent } from "../../ui";
import { readCorrectionPreview, saveCorrection } from "../api";
import {
  correctionCents,
  correctionErrorText,
  correctionToSave,
  showsCorrection,
} from "../correction";

export type CorrectionPreviewView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; preview: CorrectionPreview };

export type CorrectionView =
  | { shown: false }
  | {
      shown: true;
      preview: CorrectionPreviewView;
      amount: string;
      amountInvalid: boolean;
      reason: string;
      /** The picked tech percent while the stepper is open, else null (B260). */
      percent: number | null;
      canSave: boolean;
      saving: boolean;
      failed: string | null;
      onAmount: (text: string) => void;
      onReason: (text: string) => void;
      onChangePercent: () => void;
      onStepPercent: (delta: number) => void;
      onSave: () => void;
    };

/** The value once the owner stops changing it for the search's debounce. */
function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

type Save = { cents: number; techPercent: number | null; reason: string; key: string };

export function useCorrection(
  businessId: string | null,
  job: JobListItem | undefined,
  actions: readonly string[],
): CorrectionView {
  const queryClient = useQueryClient();
  const shown = businessId !== null && job !== undefined && showsCorrection(job, actions);
  const jobId = job?.id ?? null;
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [percent, setPercent] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // The key of the last save and what it sent: the same amount, percent and reason reuse it.
  const sent = useRef<Save | null>(null);
  // Another job starts clean, set during render so its drawer never shows A's amount.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    setAmount("");
    setReason("");
    setPercent(null);
    setFailed(null);
    sent.current = null;
  }
  const settled = useSettled(correctionCents(amount));
  // A cleared or broken amount asks for no split at once, so no stale split shows.
  const asked = correctionCents(amount) === null ? null : settled;
  const settledPercent = useSettled(percent);
  const [savedPercent, setSavedPercent] = useState<number | null>(null);
  // The saved percent asks for no split: the preview's `after` stays the amount's alone.
  const askedPercent = percent === null || settledPercent === savedPercent ? null : settledPercent;

  const query = useQuery({
    queryKey: ["jobs", "correction", businessId, jobId, asked, askedPercent],
    queryFn: () =>
      readCorrectionPreview(businessId as string, jobId as string, asked, askedPercent),
    enabled: shown,
    staleTime: 0,
    gcTime: 0,
    // The saved money stays on screen while the next split loads, never another job's.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === jobId ? previous : undefined,
  });

  const saved = query.data?.techPercent ?? null;
  if (saved !== savedPercent) setSavedPercent(saved);

  const mutation = useMutation({
    mutationFn: (save: Save) =>
      saveCorrection(
        businessId as string,
        jobId as string,
        save.cents,
        save.reason,
        save.key,
        save.techPercent,
      ),
    onSuccess: () => {
      sent.current = null;
      setAmount("");
      setReason("");
      setPercent(null);
      setFailed(null);
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error) => setFailed(correctionErrorText(codeOf(error))),
  });

  if (!shown) return { shown: false };
  let preview: CorrectionPreviewView = { state: "loading" };
  if (query.data) preview = { state: "ready", preview: query.data };
  else if (query.isError) preview = { state: "error", onRetry: () => void query.refetch() };
  const toSave = correctionToSave(amount, percent, query.data, reason);
  const canSave = toSave !== null && !mutation.isPending;
  return {
    shown: true,
    preview,
    amount,
    amountInvalid: amount.trim() !== "" && correctionCents(amount) === null,
    reason,
    percent,
    canSave,
    saving: mutation.isPending,
    failed,
    onAmount: (text) => {
      setAmount(text);
      setFailed(null);
    },
    onReason: (text) => {
      setReason(text);
      setFailed(null);
    },
    onChangePercent: () => {
      if (query.data) setPercent(query.data.techPercent);
    },
    onStepPercent: (delta) => {
      setPercent((now) => (now === null ? now : stepPercent(now, delta)));
      setFailed(null);
    },
    onSave: () => {
      if (!canSave || toSave === null) return;
      const trimmed = reason.trim();
      const last = sent.current;
      if (
        last?.cents !== toSave.cents ||
        last.techPercent !== toSave.techPercent ||
        last.reason !== trimmed
      ) {
        sent.current = { ...toSave, reason: trimmed, key: crypto.randomUUID() };
      }
      mutation.mutate(sent.current as Save);
    },
  };
}
