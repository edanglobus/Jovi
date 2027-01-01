// The version on the page and every action on it (B336). One action runs at a time, each with one
// Idempotency-Key until it is answered; after each the invoice is read again.
import {
  codeOf,
  type HeldInvoice,
  type Invoice,
  type InvoiceAction,
  isInvoiceCanceled,
  isInvoiceErased,
  type JobDetail,
  type PaymentMethod,
  type SendWay,
  versionOnPage,
  versionsOf,
  whyNoInvoice,
  withAnswer,
  withoutVersion,
} from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { downloadLink, useActionKeys, useOneAction } from "../../ui";
import {
  cancel,
  createDraft,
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
  type Arrived,
  cancelOf,
  checkProblem,
  createRefusalText,
  goneText,
  type LineNotice,
  paidNotice,
  refusalText,
} from "../invoices";
import { useFocusBack } from "./use-focus-back";
import { useInvoiceDraft } from "./use-invoice-draft";
import { usePaidWay } from "./use-paid-way";

/** The open check, with the invoice whose number and total it shows. */
export type InvoiceCheck = {
  kind: "pay" | "undo" | "send" | "cancel" | "delete";
  invoice: Invoice;
};
export type InvoiceNotice =
  | LineNotice
  /** Someone else saved the draft: the typed text stays until the person asks for the saved one. */
  | { kind: "conflict" }
  | { kind: "failed"; onRetry: () => void };

export function useInvoiceActions({
  businessId,
  job,
  held,
  current,
  canSeeCustomer,
  canUndo,
  online,
  arrived,
  onArrive,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldInvoice;
  current: Invoice;
  canSeeCustomer: boolean;
  /** Holds `job.change_amount_after_close`, which canceling needs too; display only. */
  canUndo: boolean;
  online: boolean;
  /** Create invoice was pressed right before. */
  arrived: Arrived | null;
  /** The job may have no invoice now: the screen for that says how the action went. */
  onArrive: (arrived: Arrived | null) => void;
}) {
  const client = useQueryClient();
  const query = invoiceQuery(businessId, job.id);
  const keys = useActionKeys();
  /** null: the job's current one, whichever that is after a read. */
  const [shownId, setShownId] = useState<string | null>(null);
  const [notice, setNotice] = useState<InvoiceNotice | null>(arrived?.notice ?? null);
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
  const cancelAs = cancelOf(shown, { canCancel: canUndo, hasNewer: newer !== null });
  /** Only the job's current one, once canceled, makes room for a new invoice. */
  const canCreate =
    shown.id === current.id &&
    isInvoiceCanceled(shown) &&
    !isInvoiceErased(shown) &&
    whyNoInvoice(job, canSeeCustomer) === null;

  const { busy, isAlive, isRunning, run, runAgain } = useOneAction({
    online,
    onStart: () => {
      if (!check) focus.remember();
      forget();
    },
    onError: explain,
  });
  const focus = useFocusBack(!busy && check === null, arrived !== null);

  const { way, onWay, startAgain, jobNow, paidWith } = usePaidWay({
    businessId,
    job,
    canSend: isEditing,
    isSending: check?.kind === "send",
  });

  async function explain(code: string | null, action: () => Promise<void>) {
    const refused = refusalText(code);
    if (refused !== null) return refuseAction(refused, code);
    if (code === "invoice_exists") {
      // Create invoice, after someone else did.
      setShownId(null);
      return refuse(createRefusalText(code) ?? "");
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

  /** A new action: how the last one went is old news, also on the screen for no invoice. */
  function forget() {
    setNotice(null);
    setProblem(null);
    onArrive(null);
  }

  async function refuseAction(line: string, code: string | null) {
    if (code === "invoice_changed" && draft.typedNow()) {
      // Someone else saved the draft: what is typed on it stays, beside the way to the saved one.
      return refuse(line, code, { kind: "conflict" });
    }
    await refuse(line, code);
    // Nothing can save what was typed on this draft now.
    if (isEditing && isAlive()) draft.drop();
  }

  /** Says why nothing happened, and reads all again. */
  async function refuse(
    line: string,
    code: string | null = null,
    said: InvoiceNotice = { kind: "refused", line },
  ) {
    setCheck(null);
    setNotice(said);
    // The read may find that the job has no invoice any more.
    onArrive({ notice: { kind: "refused", line: goneText(code) ?? line } });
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
  async function finish(answer: Invoice, said: InvoiceNotice | null) {
    await show(answer);
    if (!isAlive()) return;
    setCheck(null);
    setNotice(said);
    await readAgain();
  }

  const done = (line: string): LineNotice => ({ kind: "done", line });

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
    // Still waiting for the next day: nothing new was queued (B525).
    const said: InvoiceNotice = answer.emailWaitsUntil
      ? { kind: "refused", line: t("invoices.alreadyWaits") }
      : done(t("invoices.resent", { email: answer.sentTo ?? "" }));
    await finish(answer, said);
  };

  const revise = async (invoice: Invoice) => {
    const answer = await write(["revise", invoice.id], invoice, newVersion);
    await finish(answer, done(t("invoices.revised", { version: answer.version })));
  };

  const confirmPaid = async (invoice: Invoice, method: PaymentMethod) => {
    const action = actionOver("pay", invoice, method);
    const answer = await write(action, invoice, (parts) => markPaid(parts, method));
    await finish(answer, paidNotice(answer));
  };

  const confirmUndo = async (invoice: Invoice) => {
    const answer = await write(["undo", invoice.id, invoice.paidAt], invoice, undoPaid);
    await finish(answer, done(t("invoices.undone", { number: answer.number })));
  };

  /** The page shows what is left: the version the draft fixed, an older canceled invoice, or none. */
  const showWithout = async (gone: Invoice) => {
    const line = done(t("invoices.draftDeleted"));
    const left = withoutVersion(held, gone.id);
    const [older] = gone.canceledInvoices ?? [];
    // Not read yet, so "no invoice yet" would show for a moment. A failed read shows by itself.
    const unread =
      left.current === null && older
        ? await readVersion(businessId, older.id).catch(() => null)
        : null;
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!isAlive()) return;
    if (draft.base?.id === gone.id) draft.drop();
    setCheck(null);
    setShownId(null);
    setNotice(line);
    onArrive({ notice: line });
    client.setQueryData<HeldInvoice | null>(
      query.queryKey,
      unread ? { current: unread, others: [] } : left,
    );
    await readAgain();
  };

  /** Cancels the invoice, or deletes the draft, as the check showed it. */
  const confirmCancel = async (invoice: Invoice) => {
    const answer = await keys.withKey(actionOver("cancel", invoice), (idempotencyKey) =>
      cancel({ businessId, idempotencyKey }, invoice),
    );
    if (answer === null) return showWithout(invoice);
    await finish(answer, done(t("invoices.canceled", { number: answer.number })));
  };

  /** A new invoice after a canceled one, with its own number. */
  const create = async () => {
    const answer = await keys.withKey(["create", current.id], (idempotencyKey) =>
      createDraft({ businessId, jobId: job.id, idempotencyKey }),
    );
    await finish(answer, null);
  };

  /** Saves what is typed; null when it was not saved, and the page says why. */
  const save = async (isAsTyped = false): Promise<Invoice | null> => {
    const saved = await draft.save(isAlive, show, isAsTyped);
    if (saved !== "conflict") return saved;
    setNotice({ kind: "conflict" });
    return null;
  };

  /** Someone else changed the draft and nothing is typed on it: it shows as it is now. */
  const showChanged = async (now: Invoice) => {
    await show(now);
    if (isAlive()) await refuse(t("invoices.refused.changed"), "invoice_changed");
  };

  const askSend = async () => {
    if (draft.isSaved) draft.drop();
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

  /** The API can't check how the customer paid, so the job is read right before; else says why not. */
  const jobIsSame = async (how: SendWay): Promise<boolean> => {
    const jobIs = await jobNow(how);
    if (!isAlive()) return false;
    if (jobIs === "changed") {
      startAgain();
      setProblem(t("invoices.problem.jobChanged"));
    } else if (jobIs !== "same") await refuse(t(`invoices.refused.${jobIs}`));
    return jobIs === "same";
  };

  const confirmSend = async (invoice: Invoice, how: SendWay) => {
    if (!(await jobIsSame(how))) return;
    const action = actionOver("send", invoice, how);
    const answer = await write(action, invoice, (parts) => sendDraft(parts, invoice, how));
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
      const code = codeOf(error);
      const refused = refusalText(code);
      if (refused === null) throw error;
      if (isAlive()) await refuse(refused, code);
    }
  };

  const showSaved = async () => {
    await client.fetchQuery(query);
    if (isAlive()) draft.drop();
  };

  const ask = (kind: InvoiceCheck["kind"]) => () => {
    focus.remember();
    forget();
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
    /** The job's invoice now, whichever one shows. */
    current,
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
    changed: canSaveTyped && !draft.isSaved,
    isReady: draft.isReady,
    /** The draft saves itself (B959). */
    onSaveQuietly: () =>
      run(async () => {
        await save(true);
      }),
    /** How the customer paid at the close; null: they didn't, or it isn't known. */
    paidWith,
    onShowSaved: () => run(showSaved),
    actions,
    onAction,
    canAct: online && !busy,
    isBusy: busy,
    /** How the version that shows can go; null: it can't, or not by this person. */
    cancelAs,
    onCancel: () => {
      if (cancelAs) ask(cancelAs)();
    },
    onCreate: canCreate ? () => run(create) : null,
    /** Shows another version; one not read yet is read first. */
    onSee: (id: string) => run(() => see(id)),
    notice,
    check: check && {
      ...check,
      way,
      problem,
      hasUnsaved: canSaveTyped,
      busy,
      canConfirm:
        !busy &&
        online &&
        (way !== null ||
          check.kind === "undo" ||
          check.kind === "cancel" ||
          check.kind === "delete"),
      onWay,
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!isRunning()) setCheck(null);
      },
      onConfirm: () => {
        const { kind, invoice } = check;
        if (kind === "undo") run(() => confirmUndo(invoice));
        else if (kind === "cancel" || kind === "delete") run(() => confirmCancel(invoice));
        else if (way === null) return;
        else if (kind === "send") run(() => confirmSend(invoice, way));
        else if (way !== "not_paid") run(() => confirmPaid(invoice, way));
      },
    },
  };
}
export type InvoiceActions = ReturnType<typeof useInvoiceActions>;
