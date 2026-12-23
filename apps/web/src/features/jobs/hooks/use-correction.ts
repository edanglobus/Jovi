// The open job's correction (B240): the preview (saved money, then the split for the typed
// amount and the picked percent (B260), asked 250 ms after the last change), the typed amount,
// the reason (B259) and Save. One Idempotency-Key per amount, percent and reason, so Try again
// never corrects twice. A save reads the jobs and the money it changed again (../read-again.ts). Below the parts cost the API asks
// first (B267): the popup's Save anyway resends the same key with the flag.
import { type CorrectionPreview, codeOf, type JobListItem } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { stepPercent, useSettled } from "../../ui";
import { readCorrectionPreview, saveCorrection } from "../api";
import {
  correctionCents,
  correctionErrorText,
  correctionToSave,
  showsCorrection,
} from "../correction";
import { needsPartsConfirm, partsConfirmText } from "../parts-confirm";
import { readMoneyAgain } from "../read-again";

export type CorrectionPreviewView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; preview: CorrectionPreview };

export type CorrectionView =
  | { shown: false }
  | {
      shown: true;
      /** The form is open in the panel, in place of the job (B374). */
      open: boolean;
      onOpen: () => void;
      /** Back or Cancel: drops what was typed and sends nothing; off while a save is on its way. */
      onBack: () => void;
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
      /** The "Are you sure?" numbers line after a save below the parts cost ("" with no
       * preview), else null: the popup is closed (B267). */
      partsConfirm: string | null;
      onConfirmParts: () => void;
      onCancelParts: () => void;
    };

/** `confirmed`: sent with `confirmPartsAboveAmount`, kept for Try again with the same key. */
type Save = {
  businessId: string;
  jobId: string;
  cents: number;
  techPercent: number | null;
  reason: string;
  key: string;
  confirmed: boolean;
};

/** Closed (null), or the numbers line; no preview (loading or failed) still asks, without the
 * numbers (""), so Save never does nothing. */
const partsConfirmLine = (
  cents: number | null,
  preview: CorrectionPreview | undefined,
): string | null => {
  if (cents === null) return null;
  return preview ? partsConfirmText(preview.partsCents, cents) : "";
};

export function useCorrection(
  businessId: string | null,
  job: JobListItem | undefined,
  actions: readonly string[],
): CorrectionView {
  const queryClient = useQueryClient();
  const shown = businessId !== null && job !== undefined && showsCorrection(job, actions);
  const jobId = job?.id ?? null;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [percent, setPercent] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // The refused amount's cents while the parts popup is open.
  const [confirmCents, setConfirmCents] = useState<number | null>(null);
  // The key of the last save and what it sent: the same amount, percent and reason reuse it.
  const sent = useRef<Save | null>(null);
  // Another job starts clean, set during render so its drawer never shows A's amount.
  const [shownJob, setShownJob] = useState(jobId);
  const clear = () => {
    setOpen(false);
    setAmount("");
    setReason("");
    setPercent(null);
    setFailed(null);
    setConfirmCents(null);
    sent.current = null;
  };
  if (shownJob !== jobId) {
    setShownJob(jobId);
    clear();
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
        save.businessId,
        save.jobId,
        save.cents,
        save.reason,
        save.key,
        save.techPercent,
        save.confirmed,
      ),
    onSuccess: (_answer, save) => {
      // Another job may be open by now: its form is not this answer's.
      if (save.jobId === jobId) clear();
      readMoneyAgain(queryClient, save.businessId);
    },
    onError: (error, save) => {
      if (save.jobId !== jobId) return;
      const code = codeOf(error);
      if (needsPartsConfirm(code) && !save.confirmed) {
        setConfirmCents(save.cents);
        return;
      }
      setConfirmCents(null);
      setFailed(correctionErrorText(code));
    },
  });

  if (!shown) return { shown: false };
  const saving = mutation.isPending && mutation.variables.jobId === jobId;
  let preview: CorrectionPreviewView = { state: "loading" };
  if (query.data) preview = { state: "ready", preview: query.data };
  else if (query.isError) preview = { state: "error", onRetry: () => void query.refetch() };
  const toSave = correctionToSave(amount, percent, query.data, reason);
  const canSave = toSave !== null && !mutation.isPending;
  return {
    shown: true,
    open,
    onOpen: () => setOpen(true),
    onBack: () => {
      if (!saving) clear();
    },
    preview,
    amount,
    amountInvalid: amount.trim() !== "" && correctionCents(amount) === null,
    reason,
    percent,
    canSave,
    saving,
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
        sent.current = {
          ...toSave,
          businessId: businessId as string,
          jobId: jobId as string,
          reason: trimmed,
          key: crypto.randomUUID(),
          confirmed: false,
        };
      }
      mutation.mutate(sent.current as Save);
    },
    partsConfirm: partsConfirmLine(confirmCents, query.data),
    onConfirmParts: () => {
      const last = sent.current;
      if (last === null || mutation.isPending) return;
      // The refused try freed its key (B78), so the same key corrects once.
      sent.current = { ...last, confirmed: true };
      mutation.mutate(sent.current);
    },
    onCancelParts: () => setConfirmCents(null),
  };
}
