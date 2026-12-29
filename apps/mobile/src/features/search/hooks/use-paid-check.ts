// The Mark paid check open over the Jobs list, and what the list says after it (B589).
import { useCallback, useEffect, useState } from "react";
import type { PaidNote } from "../../invoices";
import type { ToPay } from "../jobs-tab";

/** `isRefused`: the list may not be seen any more, so what is to be paid goes too. */
export function usePaidCheck(isRefused: boolean) {
  const [toPay, setToPay] = useState<ToPay | null>(null);
  const [note, setNote] = useState<PaidNote | null>(null);
  // The same function at each draw: the rows get it, and draw again when it changes.
  const show = useCallback((next: ToPay | null, said: PaidNote | null = null) => {
    setToPay(next);
    setNote(said);
  }, []);
  useEffect(() => {
    if (!isRefused) return;
    setToPay(null);
    setNote(null);
  }, [isRefused]);
  return { toPay: isRefused ? null : toPay, note, show, forget: () => setNote(null) };
}
