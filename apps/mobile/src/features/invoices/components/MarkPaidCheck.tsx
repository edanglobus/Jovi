// Mark paid on another feature's list (B670), with the invoice page's own check and words. Shown while it is
// open, so each opening starts clean: one key per check and way, and Confirm again never pays twice.
import { actionKeys, codeOf, invoiceCalls, invoiceRefusal, type SendWay } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { UNPAID_KEYS } from "../invoice-read";
import { PageCheck } from "./InvoiceParts";

/** What the list says once the check has closed. */
export type PaidNote = { text: string; isError: boolean };
export interface MarkPaidCheckProps {
  businessId: string;
  invoice: { id: string; number: number; totalCents: number; customerName: string | null };
  /** False on a saved list: the invoice may have changed since. */
  canSend: boolean;
  /** It may be paid now: read the list again. The Jobs list is read again without it (`UNPAID_KEYS`). */
  onChanged?: () => void;
  onClose: (note: PaidNote | null) => void;
}

/** Null: nothing was refused. */
function refusedText(code: string | null): string | null {
  if (code === "job_not_paid") return t("invoices.jobNotPaid");
  const refusal = invoiceRefusal(code);
  // The page's words for not found point at the invoice, which a list doesn't show.
  return refusal && t(refusal === "notFound" ? "invoices.payGone" : `invoices.refused.${refusal}`);
}

export function MarkPaidCheck({
  businessId,
  invoice,
  canSend,
  onChanged,
  onClose,
}: MarkPaidCheckProps) {
  const client = useQueryClient();
  const [keys] = useState(() => actionKeys(randomUUID));
  const [way, setWay] = useState<SendWay | null>(null);
  // Confirm in the same press as the pick (the new look's tiles) has to see it.
  const picked = useRef<SendWay | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A second press before the next draw must not send twice.
  const running = useRef(false);
  // The list was refused: a late answer must not close the check opened after it.
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const readAgain = () => {
    for (const queryKey of UNPAID_KEYS) void client.invalidateQueries({ queryKey });
    onChanged?.();
  };

  /** What the list says; null: the check stays open and says why. */
  async function send(paidWith: Exclude<SendWay, "not_paid">): Promise<PaidNote | null> {
    const { id, number } = invoice;
    try {
      const { status } = await keys.withKey([paidWith], (key) =>
        invoiceCalls(api, businessId).markPaid(id, paidWith, key),
      );
      // A repeat answers the invoice as it is now: someone may have undone it.
      if (status !== "paid") return { text: t("invoices.refused.notPaid"), isError: true };
      haptic("success");
      return { text: t("invoices.markedPaid", { number }), isError: false };
    } catch (error) {
      const code = codeOf(error);
      const text = refusedText(code);
      if (text) return { text, isError: true };
      // No answer: it may be paid already.
      const isUnsure = code === null || code === "service_unavailable";
      setProblem(t(isUnsure ? "common.noAnswer" : "invoices.payFailed"));
      return null;
    }
  }

  function pickWay(next: SendWay | null) {
    // An answer on its way is the one that counts.
    if (running.current) return;
    picked.current = next;
    setWay(next);
  }

  async function confirm() {
    const way = picked.current;
    if (way === null || way === "not_paid" || running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    const note = await send(way);
    running.current = false;
    setBusy(false);
    if (note && isShown.current) onClose(note);
    readAgain();
  }

  function cancel() {
    // An answer on its way decides what shows.
    if (running.current) return;
    onClose(null);
    // The read after the failure may have failed too.
    if (problem !== null) readAgain();
  }

  return (
    <PageCheck
      view={{ check: { kind: "pay", invoice, way, problem }, busy: busy ? "confirm" : null }}
      flow={{ confirm: () => void confirm(), cancel, pickWay }}
      canSend={canSend}
      name={invoice.customerName}
    />
  );
}
