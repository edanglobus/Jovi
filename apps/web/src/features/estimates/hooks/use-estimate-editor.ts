// The estimate on the page (B334): what is typed, and every action. One runs at a time. An action
// that could overwrite someone reads the estimate again first; totals are only ever the API's.
import {
  checkEstimateForm,
  codeOf,
  type Estimate,
  type EstimateDecision,
  type EstimateForm,
  type EstimateFormField,
  type EstimateFormProblems,
  estimateActions,
  estimateForm,
  estimateFormChanged,
  type HandDecisionWay,
  isBlankEstimateLine,
} from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import {
  createDraft,
  decideByHand,
  editDraft,
  estimateQuery,
  jobQuery,
  markSent,
  newVersion,
} from "../api";
import {
  amountsChanged,
  countingEstimate,
  type HeldEstimate,
  hasMoved,
  holdsBody,
  refusalText,
} from "../estimates";
import { useActionKeys } from "./use-action-keys";

/** What is typed, over the saved estimate it started from. */
type Typed = { form: EstimateForm; base: Estimate | null };
/** The open check, with the estimate whose total it shows. */
export type EstimateCheck = { kind: "send" | EstimateDecision; estimate: Estimate };
export type EstimateNotice =
  | { kind: "refused"; line: string }
  /** Someone else saved it: the typed text stays until the person asks for the saved one. */
  | { kind: "conflict" }
  | { kind: "failed"; onRetry: () => void };

export function useEstimateEditor({
  businessId,
  jobId,
  jobOpen,
  held,
  canDecide,
  online,
}: {
  businessId: string;
  jobId: string;
  jobOpen: boolean;
  held: HeldEstimate;
  canDecide: boolean;
  online: boolean;
}) {
  const client = useQueryClient();
  const query = estimateQuery(businessId, jobId);
  const keys = useActionKeys();

  // The ref is what an action reads after its waits; the state draws it.
  const [typed, drawTyped] = useState<Typed | null>(null);
  const typedNow = useRef<Typed | null>(null);
  const setTyped = (next: Typed | null) => {
    typedNow.current = next;
    drawTyped(next);
  };
  const [problems, setProblems] = useState<EstimateFormProblems>({});
  const [notice, setNotice] = useState<EstimateNotice | null>(null);
  const [refusedEmail, setRefusedEmail] = useState(false);
  const [check, setCheck] = useState<EstimateCheck | null>(null);
  const [way, setWay] = useState<HandDecisionWay | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const { focusOn, root } = useFieldFocus();

  // Gone once the page shows another job or business, or the person left: a late answer stops here.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const base = typed ? typed.base : held.newest;
  const form = typed ? typed.form : estimateForm(held.newest);
  const counting = countingEstimate(held);
  const isEditing =
    typed !== null || estimateActions(counting, { jobOpen, canDecide }).includes("edit");
  const shown = isEditing ? base : counting;
  const actions = estimateActions(shown, { jobOpen: jobOpen || typed !== null, canDecide });

  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  async function run(action: () => Promise<void>) {
    if (running.current || !online) return;
    running.current = true;
    setBusy(true);
    setNotice(null);
    setCheckFailed(false);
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
    if (refused !== null) return showAsItIsNow(refused);
    switch (code) {
      case "not_found":
      case "forbidden":
        return forget();
      case "estimate_exists":
        return setNotice({ kind: "conflict" });
      case "total_too_large":
        return setNotice({ kind: "refused", line: t("estimates.refused.totalTooHigh") });
      case "no_customer_email":
        setCheck(null);
        return setRefusedEmail(true);
      default:
        // An open check stays open: its Confirm is the way to try again.
        if (check) return setCheckFailed(true);
        return setNotice({ kind: "failed", onRetry: () => void latest.current(action) });
    }
  }

  /** The API said no because something changed: read all again, and say why nothing happened. */
  async function showAsItIsNow(line: string) {
    setCheck(null);
    await client.invalidateQueries({ queryKey: ["jobs"] });
    if (!alive.current) return;
    setTyped(null);
    setNotice({ kind: "refused", line });
  }

  /** What was held may not be theirs to see now: it goes before the page asks again. */
  function forget() {
    setCheck(null);
    setTyped(null);
    void client.resetQueries({ queryKey: jobQuery(businessId, jobId).queryKey });
    void client.resetQueries({ queryKey: query.queryKey });
  }

  /** The saved estimate as it is right now; null once the page is gone or it is refused. */
  async function readNow(): Promise<HeldEstimate | null> {
    const now = await client.fetchQuery(query);
    return alive.current ? now : null;
  }

  /** An answer takes the place of what was held; text typed since it was sent stays. */
  async function hold(answer: Estimate, previous: Estimate | null, sent?: EstimateForm) {
    // A read asked before the write must not land over it.
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!alive.current) return;
    client.setQueryData(query.queryKey, { newest: answer, previous });
    const now = typedNow.current;
    setTyped(now && now.form !== sent ? { form: now.form, base: answer } : null);
  }

  /** Saves what is typed; null when it was not saved, and the page says why. */
  async function save(): Promise<Estimate | null> {
    const now = typedNow.current;
    if (!now) return null;
    const checked = checkEstimateForm(now.form);
    if (!checked.ok) {
      setProblems(checked.problems);
      focusOn(Object.keys(checked.problems)[0] as EstimateFormField);
      return null;
    }
    setProblems({});
    const { body } = checked;
    if (now.base === null) {
      const answer = await keys.withKey(["create", body], (key) =>
        createDraft(businessId, jobId, body, key),
      );
      await hold(answer, null, now.form);
      return answer;
    }
    const saved = await readNow();
    if (!saved) return null;
    const isSaved = holdsBody(saved.newest, body);
    if (hasMoved(saved.newest, now.base) && !isSaved) {
      setNotice({ kind: "conflict" });
      return null;
    }
    const answer =
      isSaved && saved.newest ? saved.newest : await editDraft(businessId, now.base.id, body);
    await hold(answer, saved.previous, now.form);
    return answer;
  }

  /** The saved estimate a check may ask about, with nothing left unsaved. */
  async function savedToAsk(): Promise<Estimate | null> {
    if (!typedNow.current) return base;
    const saved = await save();
    return typedNow.current ? null : saved;
  }

  const saysChanged = () => setNotice({ kind: "refused", line: t("estimates.refused.changed") });

  const askSend = async () => {
    const isUnchanged = typedNow.current === null;
    const estimate = await savedToAsk();
    if (!estimate || !alive.current) return;
    if (isUnchanged) {
      const now = await readNow();
      if (!now) return;
      if (hasMoved(now.newest, estimate)) return saysChanged();
    }
    setCheck({ kind: "send", estimate });
  };

  const confirmSend = async ({ estimate }: EstimateCheck) => {
    const wasTried = keys.has(["send", estimate.id]);
    const now = await readNow();
    if (!now) return;
    if (hasMoved(now.newest, estimate)) {
      setCheck(null);
      // The try before landed and only its answer got lost: the page already shows it as sent.
      const isSent = now.newest?.id === estimate.id && now.newest.status === "sent";
      if (!(wasTried && isSent)) saysChanged();
      return;
    }
    const answer = await keys.withKey(["send", estimate.id], (key) =>
      markSent(businessId, estimate.id, key),
    );
    await hold(answer, null);
    setCheck(null);
    setRefusedEmail(false);
  };

  const askDecision = async (decision: EstimateDecision) => {
    const estimate = await savedToAsk();
    if (!estimate || !alive.current) return;
    setWay(null);
    setCheck({ kind: decision, estimate });
  };

  const confirmDecision = async (
    { estimate }: EstimateCheck,
    decision: EstimateDecision,
    how: HandDecisionWay,
  ) => {
    const body = { decision, how, totalCents: estimate.totalCents };
    const answer = await keys.withKey(["decide", estimate.id, body], (key) =>
      decideByHand(businessId, estimate.id, body, key),
    );
    await hold(answer, null);
    setCheck(null);
    // An approval is the job's price now: the list and the drawer read it again.
    void client.invalidateQueries({ queryKey: ["jobs"] });
  };

  const revise = async (from: Estimate) => {
    const answer = await keys.withKey(["revise", from.id], (key) =>
      newVersion(businessId, from.id, key),
    );
    await hold(answer, from);
  };

  // Try again runs the action of the draw it is pressed in, with what is typed and online then.
  const latest = useRef(run);
  latest.current = run;

  const change = (next: EstimateForm) =>
    setTyped(estimateFormChanged(next, base) ? { form: next, base } : null);

  return {
    root,
    form,
    shown,
    isEditing,
    actions,
    held,
    problems,
    notice,
    busy,
    refusedEmail,
    /** Something to price: a blank line is dropped on save. */
    hasItems: form.lines.some((line) => !isBlankEstimateLine(line)),
    /** Unsaved text. */
    changed: typed !== null,
    /** The held amounts don't fit the form. */
    amountsStale: typed !== null && amountsChanged(typed.form, typed.base),
    onField: (field: EstimateFormField, next: EstimateForm) => {
      change(next);
      setProblems(({ [field]: _fixed, ...rest }) => rest);
    },
    /** An item came or went: `focus` is the item whose text gets the focus. */
    onLines: (lines: EstimateForm["lines"], focus: number) => {
      change({ ...form, lines });
      // Their numbers moved.
      setProblems(({ taxPercent, validDays, note }) => ({
        ...(taxPercent && { taxPercent }),
        ...(validDays && { validDays }),
        ...(note && { note }),
      }));
      focusOn(`lines.${focus}.text`);
    },
    onSave: () =>
      void run(async () => {
        await save();
      }),
    onShowSaved: () =>
      void run(async () => {
        const now = await readNow();
        if (!now) return;
        setTyped(null);
        setProblems({});
      }),
    onAskSend: () => void run(askSend),
    onAskDecision: (decision: EstimateDecision) => void run(() => askDecision(decision)),
    onRevise: () => {
      if (shown) void run(() => revise(shown));
    },
    check: check && {
      ...check,
      way,
      failed: checkFailed,
      canConfirm: !busy && online && (check.kind === "send" || way !== null),
      onWay: setWay,
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!running.current) setCheck(null);
      },
      onConfirm: () => {
        const { kind } = check;
        if (kind === "send") void run(() => confirmSend(check));
        else if (way) void run(() => confirmDecision(check, kind, way));
      },
    },
  };
}
export type EstimateEditor = ReturnType<typeof useEstimateEditor>;

/** Puts the focus on a form field after the next draw (the field may be new). */
function useFieldFocus() {
  const root = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState<{ field: EstimateFormField } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    root.current?.querySelector<HTMLElement>(`[data-field="${wanted.field}"]`)?.focus();
  }, [wanted]);
  return { root, focusOn: (field: EstimateFormField) => setWanted({ field }) };
}
