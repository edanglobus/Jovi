// Mark paid from a list of jobs (B589): the row has the invoice's id, number and total, so nothing is read
// before the check. The words are the invoice page's. Spec: agent-os/specs/2026-12-26-0615-phone-unpaid
import {
  actionKeys,
  codeOf,
  type InvoiceCalls,
  invoiceRefusal,
  type SendWay,
  type UnpaidInvoice,
} from "@jovi/shared";
import { t } from "../../i18n";
import { failureText, paidNotice, type SaidNotice } from "./invoice-flow";

interface Check {
  kind: "pay";
  invoice: UnpaidInvoice;
  /** A check opened again is a new action, as the list was read since. */
  press: number;
  way: SendWay | null;
  /** Why the last Confirm did not go through; it stays open. */
  problem: string | null;
}
interface State {
  check: Check | null;
  notice: SaidNotice | null;
  busy: "confirm" | null;
}
const START: State = { check: null, notice: null, busy: null };

export function createMarkPaid(deps: {
  markPaid: InvoiceCalls["markPaid"];
  newKey: () => string;
  /** The list says who is unpaid. */
  readAgain: () => void;
}) {
  const keys = actionKeys(deps.newKey);
  const listeners = new Set<() => void>();
  let state = START;
  let isOpen = false;
  let presses = 0;

  /** A late answer changes nothing once the list is gone. */
  function set(parts: Partial<State>) {
    if (!isOpen) return;
    state = { ...state, ...parts };
    for (const listener of listeners) listener();
  }

  /** Closes the check, says how it went and reads the list again. */
  function finish(notice: SaidNotice) {
    set({ ...START, notice });
    deps.readAgain();
  }

  function explain(code: string | null, check: Check) {
    const refusal = invoiceRefusal(code);
    if (!refusal) return set({ busy: null, check: { ...check, problem: failureText(code) } });
    // The page's words for it say "this is the invoice as it is now": no invoice shows here.
    const line = t(`invoices.refused.${refusal === "notFound" ? "gone" : refusal}`);
    finish({ kind: "refused", line });
  }

  return {
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    open() {
      isOpen = true;
    },
    /** The list is gone or refused: the check holds an invoice's number and total. */
    leave() {
      set(START);
      isOpen = false;
    },
    ask(invoice: UnpaidInvoice) {
      if (state.busy) return;
      presses += 1;
      const check: Check = { kind: "pay", invoice, press: presses, way: null, problem: null };
      set({ check, notice: null });
    },
    /** What was said is about the list as it was. */
    forget: () => set({ notice: null }),
    pickWay: (way: SendWay | null) => set({ check: state.check && { ...state.check, way } }),
    cancel() {
      // An answer on its way decides what shows.
      if (!state.busy) set({ check: null });
    },
    confirm() {
      const { check, busy } = state;
      if (busy || !check || check.way === null || check.way === "not_paid") return;
      const { invoice, press, way } = check;
      set({ busy: "confirm", check: { ...check, problem: null } });
      keys
        .withKey(["pay", press, way], (key) => deps.markPaid(invoice.id, way, key))
        .then((answer) => finish(paidNotice(answer)))
        .catch((error: unknown) => explain(codeOf(error), check));
    },
  };
}
export type MarkPaid = ReturnType<typeof createMarkPaid>;
