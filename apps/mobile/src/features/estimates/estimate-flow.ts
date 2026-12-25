// The estimate on the page (B485): what is typed, the open item, the checks and every action, one at a
// time. Totals are only ever the API's. The web's rules are in its use-estimate-editor.ts (B334).
// Spec: agent-os/specs/2026-12-24-0643-phone-estimates
import {
  actionKeys,
  checkEstimateForm,
  codeOf,
  countingEstimate,
  EMPTY_ESTIMATE_LINE,
  type Estimate,
  type EstimateCalls,
  type EstimateDecision,
  type EstimateForm,
  type EstimateFormField,
  type EstimateFormLine,
  type EstimateFormProblems,
  emailMark,
  estimateActions,
  estimateForm,
  estimateFormChanged,
  estimateRefusal,
  type HandDecisionWay,
  type HeldEstimate,
  hasMoved,
  isBlankEstimateLine,
  isGoneCode,
  markedEstimate,
  pricedAmountsChanged,
  saveDraftOver,
  sendSeenDraft,
  withVersion,
} from "@jovi/shared";
import type { QueryClient } from "@tanstack/react-query";
import { type TextKey, t } from "../../i18n";
import type { estimateOptions } from "./estimate-read";

/** What the page knows beside the estimate, as it is right now. */
export interface EstimateFacts {
  jobOpen: boolean;
  /** With `job.view_all`: marks the customer's answer by hand. Display only. */
  canDecide: boolean;
  /** null: the customer has none; undefined: not known. */
  email: string | null | undefined;
  /** The tax rate a new estimate starts with; undefined: none (B597). */
  startRate: number | undefined;
}

export interface EstimateCheck {
  kind: "send" | EstimateDecision;
  /** The one whose total it shows. */
  estimate: Estimate;
  way: HandDecisionWay | null;
  /** Why the last Confirm did not go through; it stays open. */
  problem: string | null;
}

export type EstimateNotice =
  | { kind: "done"; line: string }
  | { kind: "refused"; line: string }
  /** Someone else saved it: the typed text stays until the person asks for the saved one. */
  | { kind: "conflict" }
  | { kind: "failed"; line: string; onRetry: () => void };

/** The words typed over `base`, the saved one they started from, and the rate the form started with. */
type Typed = { form: EstimateForm; base: Estimate | null; rate: number | undefined };
type Task = "save" | "ask" | "confirm" | "revise" | "resend" | "read";

interface State {
  typed: Typed | null;
  problems: EstimateFormProblems;
  /** The item whose fields show; undefined: nobody pressed one yet. */
  openItem: number | null | undefined;
  check: EstimateCheck | null;
  notice: EstimateNotice | null;
  busy: Task | null;
}

const START: State = {
  typed: null,
  problems: {},
  openItem: undefined,
  check: null,
  notice: null,
  busy: null,
};
/** Nothing typed: the saved one shows. */
const AS_SAVED = { typed: null, problems: {}, openItem: undefined } satisfies Partial<State>;
const NONE: HeldEstimate = { newest: null, previous: null };
/** Refusals that change nothing about the estimate: the text stays, and one line says why. */
const REFUSED = new Map<string | null, TextKey>([
  ["total_too_large", "estimates.totalTooHigh"],
  ["no_business_address", "estimates.noAddress"],
  ["rate_limited", "estimates.limited"],
]);

export function createEstimateFlow(deps: {
  calls: EstimateCalls;
  client: QueryClient;
  jobId: string;
  /** The page's own read of the estimate: what is held is its answer. */
  query: ReturnType<typeof estimateOptions>;
  /** The start of the key of every read of this page. */
  pageKey: readonly unknown[];
  /** Other screens' reads that show the job's price. */
  pricedKeys: readonly (readonly unknown[])[];
  facts: () => EstimateFacts;
  newKey: () => string;
}) {
  const { calls, client, query, facts } = deps;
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

  const heldNow = () => client.getQueryData<HeldEstimate | null>(queryKey) ?? NONE;

  /** What the form holds: the typed text, else the saved one. */
  function typedNow(): Typed {
    if (state.typed) return state.typed;
    const base = heldNow().newest;
    const rate = facts().startRate;
    return { form: estimateForm(base, rate), base, rate };
  }

  function change(parts: Partial<EstimateForm>, rest: Partial<State>) {
    const { base, rate, form } = typedNow();
    const next = { ...form, ...parts };
    const typed = estimateFormChanged(next, base, rate) ? { form: next, base, rate } : null;
    // An open check is about the saved one, so new text closes it.
    set({ typed, check: null, ...rest });
  }

  function type(field: EstimateFormField, parts: Partial<EstimateForm>) {
    const { [field]: _fixed, ...problems } = state.problems;
    change(parts, { problems });
  }

  /** An item came or went: the items' numbers moved, so the next save asks for problems again. */
  const changeLines = (lines: EstimateFormLine[], openItem: number | null) =>
    change({ lines }, { openItem, problems: {} });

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
      if (!isOpen) void client.invalidateQueries({ queryKey });
    }
  }

  function explain(code: string | null, onRetry: () => void): Promise<void> | void {
    const refusal = estimateRefusal(code);
    if (refusal) return showAsItIsNow(t(`estimates.refused.${refusal}`));
    if (isGoneCode(code)) {
      // What was held may not be theirs to see now: it goes before the page asks again.
      set({ ...START, busy: state.busy });
      void client.resetQueries({ queryKey: deps.pageKey });
    } else if (code === "estimate_exists") {
      set({ notice: { kind: "conflict" } });
    } else if (code === "no_customer_email") {
      set({ check: null });
      refuse(t(facts().canDecide ? "estimates.noEmail" : "estimates.noEmailAskOwner"));
      // The owner sees the email: after another read the page knows it is gone.
      void client.invalidateQueries({ queryKey: deps.pageKey });
    } else sayFailed(code, onRetry);
  }

  function sayFailed(code: string | null, onRetry: () => void) {
    const refused = REFUSED.get(code);
    const isOffline = code === "service_unavailable";
    const line = t(refused ?? (isOffline ? "estimates.noInternet" : "estimates.failed"));
    // An open check stays open: its Confirm is the way to try again.
    if (state.check) set({ check: { ...state.check, problem: line } });
    else if (refused) refuse(line);
    else set({ notice: { kind: "failed", line, onRetry } });
  }

  const refuse = (line: string) => set({ notice: { kind: "refused", line } });

  /** The API said no because something changed: read all again, and say why nothing happened. */
  function showAsItIsNow(line: string) {
    set({ check: null });
    // A resend is about the version before the draft, so what is typed over the draft stays.
    const isResend = state.busy === "resend";
    return client.invalidateQueries({ queryKey: deps.pageKey }).then(() => {
      if (!isResend) set(AS_SAVED);
      refuse(line);
    });
  }

  /** The saved estimate as it is right now; null once the page was left or it is refused. */
  const readNow = () => client.fetchQuery(query).then((now) => (isOpen ? now : null));

  /** An answer takes the place of what was held. */
  const put = (answer: () => HeldEstimate) =>
    // A read asked before the write must not land over it.
    client.cancelQueries({ queryKey }).then(() => {
      if (isOpen) client.setQueryData(queryKey, answer());
    });

  /** The same for a new draft or status: text typed since `sent` went out stays, now over that one. */
  const hold = (held: HeldEstimate, sent?: EstimateForm) =>
    put(() => held).then(() => {
      const { typed } = state;
      if (typed && typed.form !== sent) set({ typed: { ...typed, base: held.newest } });
      else set({ typed: null, openItem: null });
    });

  /** Saves what is typed. The saved one, or null when nothing may be asked about it yet: the page says why. */
  async function save(): Promise<Estimate | null> {
    const { typed } = state;
    if (!typed) return heldNow().newest;
    const checked = checkEstimateForm(typed.form);
    if (!checked.ok) {
      const { problems } = checked;
      const first = Object.keys(problems).find((field) => field.startsWith("lines."));
      set({ problems, ...(first && { openItem: Number(first.split(".")[1]) }) });
      return null;
    }
    set({ problems: {} });
    const result = await write(typed.base, checked.body);
    if (result.kind === "changed") set({ notice: { kind: "conflict" } });
    if (result.kind !== "saved") return null;
    await hold(result.held, typed.form);
    // Text typed meanwhile is not in the saved one, so no check may ask about it.
    return state.typed ? null : result.held.newest;
  }

  type Body = Parameters<EstimateCalls["createDraft"]>[1];
  function write(from: Estimate | null, body: Body) {
    if (from) return saveDraftOver({ read: readNow, edit: calls.editDraft, from, body });
    return keys
      .withKey(["create", body], (key) => calls.createDraft(deps.jobId, body, key))
      .then((newest) => ({ kind: "saved" as const, held: { newest, previous: null } }));
  }

  async function ask(kind: EstimateCheck["kind"]) {
    const isSaved = state.typed === null;
    const estimate = await save();
    if (!estimate || !isOpen) return;
    if (isSaved) {
      const now = await readNow();
      if (!now) return;
      if (hasMoved(now.newest, estimate)) return refuse(t("estimates.refused.changed"));
    }
    set({ check: { kind, estimate, way: null, problem: null } });
  }

  async function confirmSend(seen: Estimate) {
    const result = await sendSeenDraft({ read: readNow, send: calls.sendDraft, seen, keys });
    if (result.kind === "gone") return;
    if (result.kind === "sent") await hold(result.held);
    set({ check: null });
    if (result.kind === "changed") refuse(t("estimates.refused.changed"));
  }

  function confirmDecision(
    { id, totalCents, updatedAt }: Estimate,
    decision: EstimateDecision,
    how: HandDecisionWay,
  ) {
    // What the check showed: the API refuses the decision if either moved since.
    const body = { decision, how, totalCents, updatedAt };
    return keys
      .withKey(["decide", id, body], (key) => calls.decideByHand(id, body, key))
      .then((newest) => {
        // An approval is the job's price now.
        deps.pricedKeys.forEach((key) => void client.invalidateQueries({ queryKey: key }));
        return hold({ newest, previous: null });
      })
      .then(() => set({ check: null }));
  }

  function resend(from: Estimate) {
    const { email } = facts();
    // Another mark or address is another email, with its own key.
    return keys
      .withKey(["resend", from.id, from.emailFailedAt, email], (key) =>
        calls.resendEmail(from.id, key),
      )
      .then((answer) =>
        // Typed text keeps the draft it started from: over a newer one, a save would hide their change.
        put(() => withVersion(heldNow(), answer)).then(() => {
          // Still marked: the line about it stays and says it.
          if (emailMark(answer) !== null) return;
          const line = email ? t("estimates.resent", { email }) : t("estimates.resentNoAddress");
          set({ notice: { kind: "done", line } });
        }),
      );
  }

  const revise = (from: Estimate) =>
    keys
      .withKey(["revise", from.id], (key) => calls.newVersion(from.id, key))
      .then((newest) => hold({ newest, previous: from }));

  /** A new estimate starts with one item open. */
  const openItemOver = (base: Estimate | null): number | null =>
    state.openItem === undefined && base === null ? 0 : (state.openItem ?? null);

  function view() {
    const held = heldNow();
    const { jobOpen, canDecide, email } = facts();
    const { form, base, rate } = typedNow();
    const changed = state.typed !== null;
    const counting = countingEstimate(held);
    const isEditing = changed || estimateActions(counting, { jobOpen, canDecide }).includes("edit");
    /** Null: none yet. */
    const shown = isEditing ? base : counting;
    const marked = jobOpen ? markedEstimate(held) : null;
    return {
      ...state,
      held,
      form: isEditing ? form : estimateForm(shown),
      /** The item whose fields show. */
      openItem: isEditing ? openItemOver(base) : null,
      changed,
      isEditing,
      shown,
      actions: estimateActions(shown, { jobOpen: jobOpen || changed, canDecide }),
      /** Something to price: a blank item is dropped on save. */
      hasItems: form.lines.some((line) => !isBlankEstimateLine(line)),
      /** The saved amounts don't fit the form: they come with the next save. */
      isStale: changed && pricedAmountsChanged(form, base, rate),
      /** The version whose email failed or went to an old address (B532). */
      marked,
      canResend:
        email !== null && estimateActions(marked, { jobOpen, canDecide }).includes("resend"),
    };
  }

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
    typeItem(at: number, part: keyof EstimateFormLine, typed: string) {
      const lines = typedNow().form.lines.map((line, one) =>
        one === at ? { ...line, [part]: typed } : line,
      );
      type(`lines.${at}.${part}`, { lines });
    },
    openItem: (at: number | null) => set({ openItem: at }),
    addItem() {
      const { lines } = typedNow().form;
      changeLines([...lines, EMPTY_ESTIMATE_LINE], lines.length);
    },
    removeItem(at: number) {
      const kept = typedNow().form.lines.filter((_, one) => one !== at);
      if (kept.length > 0) changeLines(kept, null);
      else changeLines([EMPTY_ESTIMATE_LINE], 0);
    },

    save: () => void run("save", save),
    /** Send by email, or the customer's answer: what is typed is saved first. */
    ask: (kind: EstimateCheck["kind"]) => void run("ask", () => ask(kind)),
    pickWay: (way: HandDecisionWay | null) =>
      set({ check: state.check && { ...state.check, way } }),
    cancel() {
      // An answer on its way decides what shows.
      if (!state.busy) set({ check: null });
    },
    confirm() {
      const { check } = state;
      if (!check) return;
      const { kind, estimate, way } = check;
      if (kind === "send") void run("confirm", () => confirmSend(estimate));
      else if (way) void run("confirm", () => confirmDecision(estimate, kind, way));
    },
    revise() {
      const { shown } = view();
      if (shown) void run("revise", () => revise(shown));
    },
    resend() {
      const { marked } = view();
      if (marked) void run("resend", () => resend(marked));
    },
    /** Theirs instead of what is typed. */
    showSaved: () => void run("read", () => readNow().then((now) => now && set(AS_SAVED))),
  };
}
export type EstimateFlow = ReturnType<typeof createEstimateFlow>;
export type EstimatePageView = ReturnType<EstimateFlow["view"]>;
