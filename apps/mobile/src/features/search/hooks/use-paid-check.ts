// The Mark paid check open over the Jobs list, and what the list says after it (B589).
import type { UnpaidInvoice } from "@jovi/shared";
import { useEffect, useState } from "react";
import type { PaidNote } from "../../invoices";

/** `isRefused`: the list may not be seen any more, so its invoice's number and total go too. */
export function usePaidCheck(isRefused: boolean) {
  const [invoice, setInvoice] = useState<UnpaidInvoice | null>(null);
  const [note, setNote] = useState<PaidNote | null>(null);
  const show = (next: UnpaidInvoice | null, said: PaidNote | null = null) => {
    setInvoice(next);
    setNote(said);
  };
  useEffect(() => {
    if (!isRefused) return;
    setInvoice(null);
    setNote(null);
  }, [isRefused]);
  return { invoice: isRefused ? null : invoice, note, show, forget: () => setNote(null) };
}
