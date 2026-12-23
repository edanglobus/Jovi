// The version on the page and every action on it (B336). One action runs at a time, each with one
// Idempotency-Key until it is answered; after each the invoice is read again.
import { codeOf, type Invoice, type JobDetail, type PaymentMethod } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { downloadLink, useActionKeys, useOneAction } from "../../ui";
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
  isSentAs,
  refusalText,
  type SendWay,
  versionOnPage,
  versionsOf,
  withAnswer,
} from "../invoices";
import { useFocusBack } from "./use-focus-back";
import { useInvoiceDraft } from "./use-invoice-draft";
import { usePaidWay } from "./use-paid-way";

/** The open check, with the invoice whose number and total it shows. */
export type InvoiceCheck = { kind: "pay" | "undo" | "send"; invoice: Invoice };
export type InvoiceNotice =
  | { kind: "done"; line: string }
  | { kind: "refused"; line: string }
  /** Someone else saved the draft: the typed text stays until the person asks for the saved one. */
  | { kind: "conflict" }
  | { kind: "failed"; onRetry: () => void };

export function useInvoiceActions({
  businessId,
  job,
  held,
  current,
  canUndo,
  online,
  arrived,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldInvoice;
  current: Invoice;
  /** Holds `job.change_amount_after_close`; display only. */
  canUndo: boolean;
  online: boolean;
  /** Create invoice was pressed right before: `line` is what to say about the invoice that shows. */
  arrived: { line: string | null } | null;
}) {
  const client = useQueryClient();
  const query = invoiceQuery(businessId, job.id);
  const keys = useActionKeys();
  /** null: the job's current one, whichever that is after a read. */
  const [shownId, setShownId] = useState<string | null>(null);
  const [notice, setNotice] = useState<InvoiceNotice | null>(
    arrived?.line ? { kind: "refused", line: arrived.line } : null,
  );
  const [check, setCheck] = useState<InvoiceCheck | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const draft = useInvoiceDraft(businessId, held);

  const { shown, newer, actions, canSaveTyped } = versionOnPage(
    held,
    versionsOf(held).find((one) => one.id === shownId) ?? current,
    draft.changed ? draft.base : null,
    { jobCanceled: job.status === "canceled", canUndo },
  );
  const isEditing = actions.includes("save");

  const { busy, isAlive, isRunning, run, runAgain } = useOneAction({
    online,
    onStart: () => {
      if (!check) focus.remember();
      setNotice(null);
      setProblem(null);
    },
    onError: explain,
  });
  const focus = useFocusBack(!busy && check === null, arrived !== null);

  const { way, onWay, startAgain, jobNow } = usePaidWay({
    businessId,
    job,
    canSend: isEditing,
    isSending: check?.kind === "send",
  });

  async function explain(code: string | null, action: () => Promise<void>) {
    const refused = refusalText(code);
    if (refused !== null) {
      await refuse(refused);
      // Nothing can save what was typed on this draft now.
      if (isEditing && isAlive()) draft.drop();
      return;
    }
    // An open check stays open: its Confirm is the way to try again.
    if (check) return setProblem(checkProblem(code));
    if (code === "total_too_large") {
      return setNotice({ kind: "refused", line: t("priced.totalTooHigh") });
    }
    if (code === "rate_limited") {
      return setNotice({ kind: "refused", line: t("invoices.limited") });
    }
    setNotice({ kind: "failed", onRetry: () => runAgain(action) });
  }

  /** The invoice, the job and the lists behind them; a failed read shows on the page by itself. */
  const readAgain = () => client.invalidateQueries({ queryKey: ["jobs"] });

  /** Says why nothing happened, and reads all again. */
  async function refuse(line: string) {
    setCheck(null);
    setNotice({ kind: "refused", line });
    await readAgain();
  }

  /** The page shows the version the API answered. */
  async function show(answer: Invoice) {
    // A read asked before the answer must not land over it.
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!isAlive()) return;
    client.setQueryData<HeldInvoice | null>(query.queryKey, (now) =>
      withAnswer(now ?? held, answer),
    );
    setShownId(answer.id);
  }

  /** Shows a write's answer, then reads again: it may have changed another version too. */
  async function finish(answer: Invoice, said: InvoiceNotice) {
    await show(answer);
    if (!isAlive()) return;
    setCheck(null);
    setNotice(said);
    await readAgain();
  }

  const done = (line: string): InvoiceNotice => ({ kind: "done", line });

  /**
   * `updatedAt` in a key's action: Try again and an open check hold the invoice as it was pressed, so
   * they keep their key. Once a read shows a changed one, a new press is a new action: with the old
   * key the API would answer as before and do nothing.
   */
  const actionOver = (name: string, { id, updatedAt }: Invoice, ...more: string[]) => [
    name,
    id,
    updatedAt,
    ...more,
  ];

  const write = (
    action: unknown[],
    { id }: Invoice,
    send: (parts: Parameters<typeof resend>[0]) => Promise<Invoice>,
  ) =>
    keys.withKey(action, (idempotencyKey) => send({ businessId, invoiceId: id, idempotencyKey }));

  const openPdf = async (invoice: Invoice) => {
    try {
      const url = await readPdfLink(businessId, invoice.id);
      if (isAlive()) downloadLink(document, url, { newTab: true });
    } catch (error) {
      if (refusalText(codeOf(error)) !== null) throw error;
      if (isAlive()) setNotice({ kind: "refused", line: t("invoices.pdfFailed") });
    }
  };

  const sendAgain = async (invoice: Invoice) => {
    const answer = await write(actionOver("resend", invoice), invoice, resend);
    await finish(answer, done(t("invoices.resent", { email: answer.sentTo ?? "" })));
  };

  const revise = async (invoice: Invoice) => {
    const answer = await write(["revise", invoice.id], invoice, newVersion);
    await finish(answer, done(t("invoices.revised", { version: answer.version })));
  };

  const confirmPaid = async (invoice: Invoice, method: PaymentMethod) => {
    const action = actionOver("pay", invoice, method);
    const answer = await write(action, invoice, (parts) => markPaid(parts, method));
    // A repeat answers the invoice as it is now: someone may have undone it.
    const said: InvoiceNotice =
      answer.status === "paid"
        ? done(t("invoices.markedPaid", { number: answer.number }))
        : { kind: "refused", line: t("invoices.refused.notPaid") };
    await finish(answer, said);
  };

  const confirmUndo = async (invoice: Invoice) => {
    const answer = await write(["undo", invoice.id, invoice.paidAt], invoice, undoPaid);
    await finish(answer, done(t("invoices.undone", { number: answer.number })));
  };

  /** Saves what is typed; null when it was not saved, and the page says why. */
  const save = async (): Promise<Invoice | null> => {
    const saved = await draft.save(isAlive, show);
    if (saved !== "conflict") return saved;
    setNotice({ kind: "conflict" });
    return null;
  };

  /** Someone else changed the draft and nothing is typed on it: it shows as it is now. */
  const showChanged = async (now: Invoice) => {
    await show(now);
    if (isAlive()) await refuse(t("invoices.refused.changed"));
  };

  const askSend = async () => {
    const isTyped = draft.typedNow() !== null;
    const invoice = isTyped ? await save() : await readVersion(businessId, shown.id);
    if (invoice && !isTyped && isAlive() && invoice.updatedAt !== shown.updatedAt) {
      // Text typed during the read stays, over the draft it was typed on.
      return draft.typedNow() ? setNotice({ kind: "conflict" }) : showChanged(invoice);
    }
    // Text typed while it was saved or read: the check would ask about less than the page shows.
    if (!invoice || draft.typedNow() || !isAlive()) return;
    startAgain();
    setCheck({ kind: "send", invoice });
  };

  /** Whether the open check still asks the right thing; else it says why, and nothing is sent. */
  const canStillSend = async (invoice: Invoice, now: Invoice, how: SendWay): Promise<boolean> => {
    if (now.updatedAt !== invoice.updatedAt) {
      await showChanged(now);
      return false;
    }
    const jobIs = await jobNow(how);
    if (!isAlive()) return false;
    if (jobIs === "changed") {
      startAgain();
      setProblem(t("invoices.problem.jobChanged"));
    } else if (jobIs !== "same") await refuse(t(`invoices.refused.${jobIs}`));
    return jobIs === "same";
  };

  /** `sendInvoice` can't check what the person saw, so the draft and the job are read right before it. */
  const confirmSend = async (invoice: Invoice, how: SendWay) => {
    const action = actionOver("send", invoice, how);
    const wasTried = keys.has(action);
    const now = await readVersion(businessId, invoice.id);
    if (!isAlive()) return;
    // The try before landed and only its answer got lost.
    const isSent = wasTried && isSentAs(now, how);
    if (!isSent && !(await canStillSend(invoice, now, how))) return;
    const answer = isSent ? now : await write(action, invoice, (parts) => sendDraft(parts, how));
    const line = answer.status === "paid" ? "invoices.sentPaid" : "invoices.sent";
    await finish(answer, done(t(line, { email: answer.sentTo ?? "" })));
  };

  /** Only a read: when it is refused, what is typed on the draft that shows can still be saved. */
  const see = async (id: string) => {
    try {
      await show(
        versionsOf(held).find((one) => one.id === id) ?? (await readVersion(businessId, id)),
      );
    } catch (error) {
      const refused = refusalText(codeOf(error));
      if (refused === null) throw error;
      if (isAlive()) await refuse(refused);
    }
  };

  const showSaved = async () => {
    await client.fetchQuery(query);
    if (isAlive()) draft.drop();
  };

  const ask = (kind: InvoiceCheck["kind"]) => () => {
    focus.remember();
    setNotice(null);
    setProblem(null);
    startAgain();
    setCheck({ kind, invoice: shown });
  };
  const onAction: Record<InvoiceAction, () => void> = {
    pdf: () => run(() => openPdf(shown)),
    resend: () => run(() => sendAgain(shown)),
    revise: () => run(() => revise(shown)),
    pay: ask("pay"),
    undo: ask("undo"),
    save: () =>
      run(async () => {
        await save();
      }),
    send: () => run(askSend),
  };

  return {
    root: focus.root,
    shown,
    newer,
    isEditing,
    /** The draft's form, as `PricedFields`. */
    form: {
      form: draft.form,
      problems: draft.problems,
      onField: (...typed: Parameters<typeof draft.onField>) => {
        // The page stays on this draft, whichever version is the job's current one after a read.
        setShownId(shown.id);
        draft.onField(...typed);
      },
      onLines: (...typed: Parameters<typeof draft.onLines>) => {
        setShownId(shown.id);
        draft.onLines(...typed);
      },
    },
    formRoot: draft.root,
    hasItems: draft.hasItems,
    amountsStale: draft.amountsStale,
    /** Unsaved text that can still be saved. */
    changed: canSaveTyped,
    onShowSaved: () => run(showSaved),
    actions,
    onAction,
    canAct: online && !busy,
    /** Shows another version; one not read yet is read first. */
    onSee: (id: string) => run(() => see(id)),
    notice,
    check: check && {
      ...check,
      way,
      problem,
      busy,
      canConfirm: !busy && online && (check.kind === "undo" || way !== null),
      onWay,
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!isRunning()) setCheck(null);
      },
      onConfirm: () => {
        const { kind, invoice } = check;
        if (kind === "undo") run(() => confirmUndo(invoice));
        else if (way === null) return;
        else if (kind === "send") run(() => confirmSend(invoice, way));
        else if (way !== "not_paid") run(() => confirmPaid(invoice, way));
      },
    },
  };
}
export type InvoiceActions = ReturnType<typeof useInvoiceActions>;
