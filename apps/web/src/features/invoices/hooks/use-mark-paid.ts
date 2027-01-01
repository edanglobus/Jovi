// Mark paid from a list of jobs (B373): the row has the invoice's id, number and total, so nothing is
// read before the check. Give the component a `key` of the business: a late answer then shows nothing.
import type { PaymentMethod, SendWay, UnpaidInvoice } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { useActionKeys, useOneAction, useOnline } from "../../ui";
import { markPaid } from "../api";
import {
  checkProblem,
  closedPayProblem,
  type LineNotice,
  paidNotice,
  refusalText,
} from "../invoices";
import { useFocusBack } from "./use-focus-back";

/** `isRefused`: the list the row came from was refused. */
export function useMarkPaid(businessId: string | null, isRefused: boolean) {
  const client = useQueryClient();
  const online = useOnline();
  const keys = useActionKeys();
  /** `press`: a check opened again is a new action, as the list was read since. */
  const [open, setOpen] = useState<{ invoice: UnpaidInvoice; press: string } | null>(null);
  // It holds the invoice's number and total.
  if (isRefused && open !== null) setOpen(null);
  // As the answer lands: a refusal may have closed the check since it was sent.
  const isOpenNow = useRef(false);
  isOpenNow.current = open !== null;
  const [way, setWay] = useState<SendWay | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<LineNotice | null>(null);

  const { busy, isAlive, isRunning, run } = useOneAction({
    online,
    onStart: () => setProblem(null),
    onError: explain,
  });
  const focus = useFocusBack(!busy && open === null);

  /** Closes the check, says how it went and reads the list, the open job and its invoice again. */
  async function finish(said: LineNotice) {
    setOpen(null);
    setNotice(said);
    // What the customer paid so far too.
    void client.invalidateQueries({ queryKey: ["customers"] });
    await client.invalidateQueries({ queryKey: ["jobs"] });
  }

  async function explain(code: string | null) {
    // The invoice page's line for it says "this is the invoice as it is now": no invoice shows here.
    const line = code === "not_found" ? t("invoices.refused.gone") : refusalText(code);
    if (line === null && isOpenNow.current) return setProblem(checkProblem(code));
    await finish({ kind: "refused", line: line ?? closedPayProblem(code) });
  }

  const confirm = async (business: string, asked: NonNullable<typeof open>, how: PaymentMethod) => {
    const answer = await keys.withKey(["pay", asked.press, how], (idempotencyKey) =>
      markPaid({ businessId: business, invoiceId: asked.invoice.id, idempotencyKey }, how),
    );
    if (isAlive()) await finish(paidNotice(answer));
  };

  return {
    /** Goes on the page: the focus goes to its title when the pressed button is gone. */
    root: focus.root,
    notice,
    onAsk: (invoice: UnpaidInvoice) => {
      if (isRunning()) return;
      focus.remember();
      setNotice(null);
      setProblem(null);
      setWay(null);
      setOpen({ invoice, press: crypto.randomUUID() });
    },
    /** What was said is about the list as it was. */
    onForget: () => setNotice(null),
    check: open && {
      kind: "pay" as const,
      invoice: open.invoice,
      way,
      problem,
      busy,
      canConfirm: !busy && online && way !== null,
      onWay: setWay,
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!isRunning()) setOpen(null);
      },
      onConfirm: () => {
        if (businessId === null || way === null || way === "not_paid") return;
        run(() => confirm(businessId, open, way));
      },
    },
  };
}
export type MarkPaid = ReturnType<typeof useMarkPaid>;
