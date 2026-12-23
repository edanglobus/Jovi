// The version on the page and every action on it (B336). One action runs at a time, each with one
// Idempotency-Key until it is answered; after each the invoice is read again.
import { codeOf, type Invoice, type JobDetail, type PaymentMethod } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { downloadLink, useActionKeys } from "../../ui";
import {
  invoiceQuery,
  markPaid,
  newVersion,
  readPdfLink,
  readVersion,
  resend,
  sendDraft,
  undoPaid,
} from "../api";
import {
  checkProblem,
  type HeldInvoice,
  type InvoiceAction,
  invoiceActions,
  newerOf,
  refusalText,
  versionsOf,
  withAnswer,
} from "../invoices";
import { useFocusBack } from "./use-focus-back";

/** The open check, with the invoice whose number and total it shows. */
export type InvoiceCheck = { kind: "pay" | "undo" | "send"; invoice: Invoice };
export type InvoiceNotice =
  | { kind: "done"; line: string }
  | { kind: "refused"; line: string }
  | { kind: "failed"; onRetry: () => void };

export function useInvoiceActions({
  businessId,
  job,
  held,
  current,
  canUndo,
  online,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldInvoice;
  current: Invoice;
  /** Holds `job.change_amount_after_close`; display only. */
  canUndo: boolean;
  online: boolean;
}) {
  const client = useQueryClient();
  const query = invoiceQuery(businessId, job.id);
  const keys = useActionKeys();
  /** null: the job's current one, whichever that is after a read. */
  const [shownId, setShownId] = useState<string | null>(null);
  const [notice, setNotice] = useState<InvoiceNotice | null>(null);
  const [check, setCheck] = useState<InvoiceCheck | null>(null);
  const [way, setWay] = useState<PaymentMethod | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const focus = useFocusBack(!busy && check === null);

  // Gone once the page shows another job or business, or the person left: a late answer stops here.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const shown = versionsOf(held).find((one) => one.id === shownId) ?? current;
  const newer = newerOf(held, shown);

  async function run(action: () => Promise<void>) {
    if (running.current || !online) return;
    if (!check) focus.remember();
    running.current = true;
    setBusy(true);
    setNotice(null);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      if (alive.current) await explain(codeOf(error), action);
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function explain(code: string | null, action: () => Promise<void>) {
    const refused = refusalText(code);
    if (refused !== null) {
      setCheck(null);
      setNotice({ kind: "refused", line: refused });
      return readAgain();
    }
    // An open check stays open: its Confirm is the way to try again.
    if (check) return setProblem(checkProblem(code));
    if (code === "rate_limited") {
      return setNotice({ kind: "refused", line: t("invoices.limited") });
    }
    setNotice({ kind: "failed", onRetry: () => void latest.current(action) });
  }

  /** The invoice, the job and the lists behind them; a failed read shows on the page by itself. */
  const readAgain = () => client.invalidateQueries({ queryKey: ["jobs"] });

  /** The page shows the version the API answered. */
  async function show(answer: Invoice) {
    // A read asked before the answer must not land over it.
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!alive.current) return;
    client.setQueryData<HeldInvoice | null>(query.queryKey, (now) =>
      withAnswer(now ?? held, answer),
    );
    setShownId(answer.id);
  }

  /** Shows a write's answer, then reads again: it may have changed another version too. */
  async function finish(answer: Invoice, line: string | null) {
    await show(answer);
    if (!alive.current) return;
    setCheck(null);
    if (line !== null) setNotice({ kind: "done", line });
    await readAgain();
  }

  /**
   * `updatedAt` in an action: Try again and an open check hold the invoice as it was pressed, so
   * they keep their key. Once a read shows a changed one, a new press is a new action: with the old
   * key the API would answer as before and do nothing.
   */
  const write = (
    action: unknown[],
    { id }: Invoice,
    send: (parts: Parameters<typeof resend>[0]) => Promise<Invoice>,
  ) =>
    keys.withKey(action, (idempotencyKey) => send({ businessId, invoiceId: id, idempotencyKey }));

  const openPdf = async (invoice: Invoice) => {
    try {
      const url = await readPdfLink(businessId, invoice.id);
      if (alive.current) downloadLink(document, url, { newTab: true });
    } catch (error) {
      if (refusalText(codeOf(error)) !== null) throw error;
      if (alive.current) setNotice({ kind: "refused", line: t("invoices.pdfFailed") });
    }
  };

  const sendAgain = async (invoice: Invoice) => {
    const answer = await write(["resend", invoice.id, invoice.updatedAt], invoice, resend);
    await finish(answer, t("invoices.resent", { email: answer.sentTo ?? "" }));
  };

  const revise = async (invoice: Invoice) => {
    const answer = await write(["revise", invoice.id], invoice, newVersion);
    await finish(answer, t("invoices.revised", { version: answer.version }));
  };

  const confirmPaid = async (invoice: Invoice, method: PaymentMethod) => {
    const action = ["pay", invoice.id, invoice.updatedAt, method];
    const answer = await write(action, invoice, (parts) => markPaid(parts, method));
    await finish(answer, t("invoices.markedPaid", { number: answer.number }));
  };

  const confirmUndo = async (invoice: Invoice) => {
    const answer = await write(["undo", invoice.id, invoice.paidAt], invoice, undoPaid);
    await finish(answer, t("invoices.undone", { number: answer.number }));
  };

  /** `sendInvoice` can't check what the person saw, so the draft is read again right before it. */
  const confirmSend = async (invoice: Invoice) => {
    const action = ["send", invoice.id, invoice.updatedAt];
    const wasTried = keys.has(action);
    const now = await readVersion(businessId, invoice.id);
    if (!alive.current) return;
    // The try before landed and only its answer got lost.
    const isSent = wasTried && now.status === "sent";
    if (!isSent && now.updatedAt !== invoice.updatedAt) {
      await show(now);
      if (!alive.current) return;
      setCheck(null);
      setNotice({ kind: "refused", line: t("invoices.refused.changed") });
      return readAgain();
    }
    const answer = isSent ? now : await write(action, invoice, sendDraft);
    await finish(answer, t("invoices.sent", { email: answer.sentTo ?? "" }));
  };

  // Try again runs the action of the draw it is pressed in, online or not then.
  const latest = useRef(run);
  latest.current = run;

  const ask = (kind: InvoiceCheck["kind"]) => () => {
    focus.remember();
    setNotice(null);
    setProblem(null);
    setWay(null);
    setCheck({ kind, invoice: shown });
  };
  const onAction: Record<InvoiceAction, () => void> = {
    pdf: () => void run(() => openPdf(shown)),
    resend: () => void run(() => sendAgain(shown)),
    revise: () => void run(() => revise(shown)),
    pay: ask("pay"),
    undo: ask("undo"),
    send: ask("send"),
  };

  return {
    root: focus.root,
    shown,
    newer,
    actions: invoiceActions(shown, {
      jobCanceled: job.status === "canceled",
      canUndo,
      hasNewer: newer !== null,
    }),
    onAction,
    canAct: online && !busy,
    /** Shows another version; one not read yet is read first. */
    onSee: (id: string) => {
      const known = versionsOf(held).find((one) => one.id === id);
      void run(async () => show(known ?? (await readVersion(businessId, id))));
    },
    notice,
    check: check && {
      ...check,
      way,
      problem,
      busy,
      canConfirm: !busy && online && (check.kind !== "pay" || way !== null),
      onWay: setWay,
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!running.current) setCheck(null);
      },
      onConfirm: () => {
        const { kind, invoice } = check;
        if (kind === "send") void run(() => confirmSend(invoice));
        else if (kind === "undo") void run(() => confirmUndo(invoice));
        else if (way) void run(() => confirmPaid(invoice, way));
      },
    },
  };
}
export type InvoiceActions = ReturnType<typeof useInvoiceActions>;
