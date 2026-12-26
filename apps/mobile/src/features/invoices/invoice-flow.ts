// The invoice on the page (B563): which version shows, what is typed on a draft, the checks and every
// action, one at a time. Totals are only ever the API's. The web's rules are in its use-invoice-actions.ts
// (B336, B562). Spec: agent-os/specs/2026-12-26-0430-phone-invoices
import {
  actionKeys,
  checkPricedForm,
  codeOf,
  createInvoiceRefusal,
  type HeldInvoice,
  type Invoice,
  type InvoiceAction,
  type InvoiceCalls,
  invoiceRefusal,
  isBlankPricedLine,
  type JobDetail,
  type PricedForm,
  type PricedFormField,
  type PricedFormLine,
  type PricedFormProblems,
  pricedAmountsChanged,
  pricedForm,
  pricedFormChanged,
  type SendWay,
  saveInvoiceOver,
  versionOnPage,
  versionsOf,
  withAnswer,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { type TextKey, t } from "../../i18n";
import { itemEdits, type PressNotice } from "../priced";
import type { ShareDevice } from "../shell";
import type { invoiceOptions, jobOptions } from "./invoice-read";

/** One line about the last press, with nothing to press. */
export type SaidNotice = Extract<PressNotice, { kind: "done" | "refused" }>;

/** What the page knows beside the invoice, as it is right now. */
export interface InvoiceFacts {
  job: Pick<JobDetail, "status">;
  /** With `job.change_amount_after_close`. Display only. */
  canUndo: boolean;
}

/** How the job was paid at its close, as far as a send knows: null when a done job's can't be read. */
type AtClose = { isDone: boolean; way: SendWay | null };

/** The open check, with the invoice whose number and total it shows. */
export interface InvoiceCheck {
  kind: "pay" | "undo" | "send";
  invoice: Invoice;
  way: SendWay | null;
  /** What a send's `way` was picked over. */
  atClose: AtClose | null;
  /** Why the last Confirm did not go through; it stays open. */
  problem: string | null;
}

/** The words typed over `base`, the saved draft they started from. */
type Typed = { form: PricedForm; base: Invoice };
type Task = "create" | "save" | "ask" | "confirm" | "revise" | "resend" | "pdf" | "read";

interface State {
  /** null: the job's current one, whichever that is after a read. */
  shownId: string | null;
  typed: Typed | null;
  problems: PricedFormProblems;
  openItem: number | null;
  check: InvoiceCheck | null;
  notice: PressNotice | null;
  busy: Task | null;
}

const AS_SAVED = { typed: null, problems: {}, openItem: null } satisfies Partial<State>;
const START: State = { ...AS_SAVED, shownId: null, check: null, notice: null, busy: null };
const NONE: HeldInvoice = { current: null, others: [] };
/** Failures that change nothing about the invoice: one line says why. */
const REFUSED = new Map<string | null, TextKey>([
  ["total_too_large", "priced.totalTooHigh"],
  ["rate_limited", "priced.limited"],
  ["no_customer_email", "invoices.noEmail"],
  ["no_business_address", "priced.noAddress"],
  ["no_lines", "invoices.noLines"],
]);

/** Why nothing changed. */
export const failureText = (code: string | null): string =>
  t(REFUSED.get(code) ?? (code === "service_unavailable" ? "priced.noInternet" : "priced.failed"));

/** What a mark as paid came to. A repeat answers the invoice as it is now: someone may have undone it. */
export const paidNotice = ({ status, number }: Pick<Invoice, "status" | "number">): SaidNotice =>
  status === "paid"
    ? { kind: "done", line: t("invoices.markedPaid", { number }) }
    : { kind: "refused", line: t("invoices.refused.notPaid") };

export function createInvoiceFlow(deps: {
  calls: InvoiceCalls;
  client: QueryClient;
  jobId: string;
  /** The page's own reads: what is held is their answer. */
  query: ReturnType<typeof invoiceOptions>;
  jobQuery: ReturnType<typeof jobOptions>;
  /** The start of the key of every read of this page. */
  pageKey: readonly unknown[];
  /** Other screens' reads that say what is unpaid. */
  otherKeys: readonly (readonly unknown[])[];
  facts: () => InvoiceFacts;
  newKey: () => string;
  /** Asked at the press: it is bound to the person signed in then. */
  shareDevice: () => Pick<ShareDevice, "downloadFile" | "share">;
}) {
  const { calls, client, query, jobQuery, facts } = deps;
  const { queryKey } = query;
  const keys = actionKeys(deps.newKey);
  const listeners = new Set<() => void>();
  let state = START;
  let isOpen = false;

  /** A late answer changes nothing once the page was left. */
  function set(parts: Partial<State>) {
    if (!isOpen) return;
    state = { ...state, ...parts };
    for (const listener of listeners) listener();
  }

  const heldNow = () => client.getQueryData<HeldInvoice | null>(queryKey) ?? NONE;

  /** The version that shows and what it offers; null: the job has none yet. */
  function onPage() {
    const held = heldNow();
    if (!held.current) return null;
    const read = versionsOf(held).find((one) => one.id === state.shownId) ?? held.current;
    const { job, canUndo } = facts();
    const jobCanceled = job.status === "canceled";
    return versionOnPage(held, read, state.typed?.base ?? null, { jobCanceled, canUndo });
  }

  /** The draft's form: the typed text, else the saved one. */
  const typedOver = (base: Invoice): Typed =>
    state.typed?.base.id === base.id ? state.typed : { form: pricedForm(base), base };

  function change(parts: Partial<PricedForm>, rest: Partial<State>) {
    const page = onPage();
    if (!page?.actions.includes("save")) return;
    const { form, base } = typedOver(page.shown);
    const next = { ...form, ...parts };
    const typed = pricedFormChanged(next, base) ? { form: next, base } : null;
    // The page stays on this draft, whichever version is the current one after a read.
    set({ typed, shownId: base.id, check: null, ...rest });
  }

  function type(field: PricedFormField, parts: Partial<PricedForm>) {
    const { [field]: _fixed, ...problems } = state.problems;
    change(parts, { problems });
  }

  const linesNow = (): PricedFormLine[] => {
    const page = onPage();
    return page ? typedOver(page.shown).form.lines : [];
  };

  async function run(busy: Task, action: () => Promise<unknown>) {
    if (state.busy) return;
    const { check } = state;
    set({ busy, notice: null, check: check && { ...check, problem: null } });
    try {
      await action();
    } catch (error) {
      if (isOpen) await explain(codeOf(error), () => void run(busy, action));
    } finally {
      set({ busy: null });
      // The page was left before the answer: the card on the job's page reads what came of it.
      if (!isOpen) void readAgain();
    }
  }

  const readAgain = () => {
    for (const key of deps.otherKeys) void client.invalidateQueries({ queryKey: key });
    return client.invalidateQueries({ queryKey: deps.pageKey });
  };

  const say = (line: string) => set({ notice: { kind: "refused", line } });

  /** Says why nothing happened, and reads all again. */
  function refuse(line: string) {
    set({ check: null });
    say(line);
    return readAgain();
  }

  function explain(code: string | null, onRetry: () => void): Promise<void> | void {
    if (state.busy === "create") {
      const why = createInvoiceRefusal(code);
      if (why) return refuse(createText(why));
    }
    const refusal = invoiceRefusal(code);
    if (refusal) {
      const wasEditing = onPage()?.actions.includes("save");
      return refuse(t(`invoices.refused.${refusal}`)).then(() => {
        // Nothing can save what was typed on this draft now. Only a read: the text stays.
        if (wasEditing && state.busy !== "read") set(AS_SAVED);
      });
    }
    const refused = REFUSED.get(code);
    const line = failureText(code);
    // An open check stays open: its Confirm is the way to try again.
    if (state.check) set({ check: { ...state.check, problem: line } });
    else if (refused) say(line);
    else set({ notice: { kind: "failed", line, onRetry } });
  }

  /** An answer takes its place in what was held, and the page shows it. */
  const show = (answer: Invoice) =>
    // A read asked before the answer must not land over it.
    client.cancelQueries({ queryKey }).then(() => {
      if (!isOpen) return;
      client.setQueryData(queryKey, withAnswer(heldNow(), answer));
      set({ shownId: answer.id });
    });

  /** Shows a write's answer, then reads again: it may have changed another version too. */
  const finish = (answer: Invoice, notice: PressNotice | null) =>
    show(answer).then(() => {
      set({ check: null, notice, openItem: null });
      return readAgain();
    });
  const done = (line: string): PressNotice => ({ kind: "done", line });

  function create() {
    return keys
      .withKey(["create"], (key) => calls.createDraft(deps.jobId, key))
      .then((answer) => finish(answer, null));
  }

  /** Saves what is typed. The saved draft, or null when nothing may be sent yet: the page says why. */
  async function save({ form, base }: Typed): Promise<Invoice | null> {
    const checked = checkPricedForm(form);
    if (!checked.ok) {
      const { problems } = checked;
      const first = Object.keys(problems).find((field) => field.startsWith("lines."));
      set({ problems, ...(first && { openItem: Number(first.split(".")[1]) }) });
      return null;
    }
    set({ problems: {} });
    const asRead = versionsOf(heldNow()).find((one) => one.id === base.id) ?? null;
    const edits = { edit: calls.editDraft, read: calls.readVersion };
    const answer = await saveInvoiceOver(edits, base, checked.body, asRead);
    if (answer === "conflict") {
      set({ notice: { kind: "conflict" } });
      return null;
    }
    await show(answer);
    const { typed } = state;
    if (!typed || typed.form === form) {
      set(AS_SAVED);
      return answer;
    }
    // Typed while it was saved: it stays, now over that one, and no check may ask about less.
    set({ typed: { ...typed, base: answer } });
    return null;
  }

  /** A done job's payment method, else not paid yet. Who paid at the close gets no bill that is due. */
  const wayAtClose = (isDone: boolean): Promise<SendWay> =>
    isDone ? calls.readPaidWith(deps.jobId) : Promise.resolve("not_paid" as const);

  async function askSend(shown: Invoice) {
    const { typed } = state;
    const invoice = typed ? await save(typed) : await calls.readVersion(shown.id);
    if (!invoice || !isOpen) return;
    if (!typed && invoice.updatedAt !== shown.updatedAt) {
      // Text typed during the read stays, over the draft it was typed on.
      if (state.typed) return set({ notice: { kind: "conflict" } });
      await show(invoice);
      return refuse(t("invoices.refused.changed"));
    }
    if (state.typed) return;
    const isDone = facts().job.status === "done";
    // Not known: nothing is picked, and the send waits for a pick.
    const way = await wayAtClose(isDone).catch(() => null);
    set({ check: { kind: "send", invoice, way, atClose: { isDone, way }, problem: null } });
  }

  /** The job's payment method as it is now. One never read before counts as not known still. */
  const wayNow = (isDone: boolean, known: SendWay | null, wasDone: boolean) =>
    wayAtClose(isDone).catch((error: unknown) => {
      // The person picked by hand, knowing the job is done.
      if (wasDone && known === null) return null;
      throw error;
    });

  /** The API can't check how the customer paid, so the job is read right before; true: go on. */
  async function isStillSo({ invoice, atClose }: InvoiceCheck, way: SendWay): Promise<boolean> {
    await client.cancelQueries({ queryKey: jobQuery.queryKey });
    const job = await client.fetchQuery(jobQuery);
    if (!job || job.status === "canceled") {
      await refuse(t(`invoices.refused.${job ? "jobCanceled" : "notFound"}`));
      return false;
    }
    const isDone = job.status === "done";
    const seen = atClose ?? { isDone, way: null };
    const paid = await wayNow(isDone, seen.way, seen.isDone);
    if (isDone === seen.isDone && (paid === seen.way || paid === way)) return isOpen;
    const problem = t("invoices.jobChanged");
    set({ check: { kind: "send", invoice, way: paid, atClose: { isDone, way: paid }, problem } });
    return false;
  }

  async function confirmSend(check: InvoiceCheck, way: SendWay) {
    if (!(await isStillSo(check, way))) return;
    const { invoice } = check;
    const answer = await keys.withKey(["send", invoice.id, invoice.updatedAt, way], (key) =>
      calls.sendDraft(invoice, way, key),
    );
    const words = answer.status === "paid" ? "invoices.sentPaid" : "invoices.sent";
    return finish(answer, done(t(words, { email: answer.sentTo ?? "" })));
  }

  // `updatedAt` in a key: Try again and an open check keep theirs; once a read shows a changed invoice, a
  // new press is a new action.
  function confirm(check: InvoiceCheck, way: SendWay | null): Promise<unknown> | undefined {
    const { kind, invoice } = check;
    const { id, number, updatedAt, paidAt } = invoice;
    if (kind === "undo") {
      return keys
        .withKey(["undo", id, paidAt], (key) => calls.undoPaid(id, key))
        .then((answer) => finish(answer, done(t("invoices.undone", { number }))));
    }
    if (way === null) return undefined;
    if (kind === "send") return confirmSend(check, way);
    if (way === "not_paid") return undefined;
    return keys
      .withKey(["pay", id, updatedAt, way], (key) => calls.markPaid(id, way, key))
      .then((answer) => finish(answer, paidNotice(answer)));
  }

  const resend = ({ id, updatedAt }: Invoice) =>
    keys
      .withKey(["resend", id, updatedAt], (key) => calls.resend(id, key))
      .then((answer) =>
        finish(
          answer,
          // Still waiting for the next day: nothing new was queued (B525).
          answer.emailWaitsUntil
            ? { kind: "refused", line: t("invoices.alreadyWaits") }
            : done(t("invoices.resent", { email: answer.sentTo ?? "" })),
        ),
      );

  const revise = ({ id }: Invoice) =>
    keys
      .withKey(["revise", id], (key) => calls.newVersion(id, key))
      .then((answer) => finish(answer, done(t("invoices.revised", { version: answer.version }))));

  /** The link is never kept: it goes straight into the file the share sheet opens. */
  function openPdf({ id, number }: Invoice) {
    const device = deps.shareDevice();
    return calls
      .readPdfLink(id)
      .then((url) => device.downloadFile(url, t("invoices.pdfName", { number })))
      .then((uri) => (isOpen ? device.share(uri, "application/pdf") : undefined))
      .catch((error: unknown) => {
        if (invoiceRefusal(codeOf(error))) throw error;
        say(t("invoices.pdfFailed"));
      });
  }

  const see = (id: string) => {
    const seen = versionsOf(heldNow()).find((one) => one.id === id);
    return (seen ? Promise.resolve(seen) : calls.readVersion(id)).then(show);
  };

  function view() {
    const held = heldNow();
    const page = onPage();
    const shown = page?.shown ?? null;
    const isEditing = page?.actions.includes("save") ?? false;
    const { form, base } = shown ? typedOver(shown) : { form: pricedForm(null), base: null };
    return {
      ...state,
      held,
      shown,
      newer: page?.newer ?? null,
      actions: page?.actions ?? [],
      form: isEditing ? form : pricedForm(shown),
      isEditing,
      openItem: isEditing ? state.openItem : null,
      /** Unsaved text that can still be saved. */
      changed: page?.canSaveTyped ?? false,
      /** Something to bill: a blank item is dropped on save. */
      hasItems: form.lines.some((line) => !isBlankPricedLine(line)),
      isStale: isEditing && pricedAmountsChanged(form, base),
    };
  }

  /** Opens the check of Mark as paid or Undo paid. */
  function askPaid(kind: "pay" | "undo", invoice: Invoice) {
    if (state.busy) return;
    set({ notice: null, check: { kind, invoice, way: null, atClose: null, problem: null } });
  }

  const onShown = (action: (shown: Invoice) => void) => () => {
    const shown = onPage()?.shown;
    if (shown) action(shown);
  };
  const press: Record<InvoiceAction, () => void> = {
    pdf: onShown((shown) => void run("pdf", () => openPdf(shown))),
    resend: onShown((shown) => void run("resend", () => resend(shown))),
    revise: onShown((shown) => void run("revise", () => revise(shown))),
    pay: onShown((shown) => askPaid("pay", shown)),
    undo: onShown((shown) => askPaid("undo", shown)),
    save: () => {
      if (!state.typed) return;
      // Read again at each try: Try again saves the text as it is then.
      void run("save", async () => (state.typed ? save(state.typed) : null));
    },
    send: onShown((shown) => void run("ask", () => askSend(shown))),
  };

  return {
    /** Changes with everything the flow itself knows, for `useSyncExternalStore`. */
    state: () => state,
    view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    open() {
      isOpen = true;
    },
    /** The page is gone: so is what was typed. */
    leave() {
      isOpen = false;
      state = START;
    },

    type,
    openItem: (at: number | null) => set({ openItem: at }),
    ...itemEdits({
      linesNow,
      onType: (field, lines) => type(field, { lines }),
      // The next save asks for problems again.
      onLines: (lines, openItem) => change({ lines }, { openItem, problems: {} }),
    }),

    create: () => void run("create", create),
    press,
    /** Shows another version; one not read yet is read first. */
    see: (id: string) => void run("read", () => see(id)),
    pickWay: (way: SendWay | null) => set({ check: state.check && { ...state.check, way } }),
    cancel() {
      // An answer on its way decides what shows.
      if (!state.busy) set({ check: null });
    },
    confirm() {
      const { check } = state;
      if (check) void run("confirm", async () => confirm(check, check.way));
    },
    /** Theirs instead of what is typed. */
    showSaved: () => void run("read", () => client.fetchQuery(query).then(() => set(AS_SAVED))),
  };
}
export type InvoiceFlow = ReturnType<typeof createInvoiceFlow>;
export type InvoicePageView = ReturnType<InvoiceFlow["view"]>;

function createText(why: NonNullable<ReturnType<typeof createInvoiceRefusal>>): string {
  if (why === "noAccess") return t("invoices.refused.noAccess");
  return t(why === "totalTooHigh" ? "priced.totalTooHigh" : `invoices.create.${why}`);
}
