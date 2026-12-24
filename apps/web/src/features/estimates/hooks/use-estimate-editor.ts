// The estimate on the page (B334): what is typed, and every action. One runs at a time. An action
// that could overwrite someone reads the estimate again first; totals are only ever the API's.
import {
  checkEstimateForm,
  codeOf,
  type Estimate,
  type EstimateDecision,
  type EstimateForm,
  type EstimateFormBody,
  estimateActions,
  estimateForm,
  estimateFormChanged,
  type HandDecisionWay,
  isBlankEstimateLine,
  pricedAmountsChanged,
} from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { useActionKeys, useOneAction, useTypedForm } from "../../ui";
import {
  createDraft,
  decideByHand,
  editDraft,
  estimateQuery,
  jobQuery,
  newVersion,
  resendEmail,
  sendDraft,
} from "../api";
import {
  checkProblem,
  countingEstimate,
  emailMark,
  type HeldEstimate,
  hasMoved,
  holdsBody,
  markedEstimate,
  refusalText,
  resendProblem,
  withVersion,
} from "../estimates";

/** The page asks for job.close, so whoever is here may decide by hand. */
const canDecide = true;

/** The open check, with the estimate whose total it shows. */
export type EstimateCheck = { kind: "send" | EstimateDecision; estimate: Estimate };
export type EstimateNotice =
  | { kind: "done"; line: string }
  | { kind: "refused"; line: string }
  /** Someone else saved it: the typed text stays until the person asks for the saved one. */
  | { kind: "conflict" }
  | { kind: "failed"; onRetry: () => void };

export function useEstimateEditor({
  businessId,
  jobId,
  jobOpen,
  held,
  startRate,
  email,
  online,
}: {
  businessId: string;
  jobId: string;
  jobOpen: boolean;
  held: HeldEstimate;
  /** The tax rate a new estimate starts with, in basis points; undefined: none (B487). */
  startRate: number | undefined;
  /** null: the customer has none; undefined: not known. */
  email: string | null | undefined;
  online: boolean;
}) {
  const client = useQueryClient();
  const query = estimateQuery(businessId, jobId);
  const keys = useActionKeys();

  // The rate the form started with. Typed text is compared with that one, never with a later read.
  const [rate, setRate] = useState(startRate);
  const text = useTypedForm({
    saved: held.newest,
    formOf: (saved: Estimate | null) => estimateForm(saved, rate),
    isChanged: (form: EstimateForm, saved: Estimate | null) =>
      estimateFormChanged(form, saved, rate),
    check: checkEstimateForm,
  });
  if (!text.changed && rate !== startRate) setRate(startRate);
  const [notice, setNotice] = useState<EstimateNotice | null>(null);
  const [refusedEmail, setRefusedEmail] = useState(false);
  const [check, setCheck] = useState<EstimateCheck | null>(null);
  const [way, setWay] = useState<HandDecisionWay | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { base, form, changed } = text;
  const counting = countingEstimate(held);
  const isEditing = changed || estimateActions(counting, { jobOpen, canDecide }).includes("edit");
  const shown = isEditing ? base : counting;
  const actions = estimateActions(shown, { jobOpen: jobOpen || changed, canDecide });

  const marked = jobOpen ? markedEstimate(held) : null;
  const canResend =
    email !== null && estimateActions(marked, { jobOpen, canDecide }).includes("resend");

  const { busy, isAlive, isRunning, run, runAgain } = useOneAction({
    online,
    onStart: () => {
      setNotice(null);
      setProblem(null);
    },
    onError: explain,
  });

  async function explain(code: string | null, action: () => Promise<void>) {
    const refused = refusalText(code);
    if (refused !== null) return showAsItIsNow(refused);
    switch (code) {
      case "not_found":
      case "permission_denied":
      case "no_business":
        return forget();
      case "estimate_exists":
        return setNotice({ kind: "conflict" });
      case "total_too_large":
        return setNotice({ kind: "refused", line: t("priced.totalTooHigh") });
      case "no_customer_email":
        setCheck(null);
        return setRefusedEmail(true);
      default:
        // An open check stays open: its Confirm is the way to try again.
        if (check) return setProblem(checkProblem(code));
        return setNotice({ kind: "failed", onRetry: () => runAgain(action) });
    }
  }

  /** The API said no because something changed: read all again, and say why nothing happened. */
  async function showAsItIsNow(line: string) {
    setCheck(null);
    await client.invalidateQueries({ queryKey: ["jobs"] });
    if (!isAlive()) return;
    text.drop();
    setNotice({ kind: "refused", line });
  }

  /** What was held may not be theirs to see now: it goes before the page asks again. */
  function forget() {
    setCheck(null);
    text.drop();
    void client.resetQueries({ queryKey: jobQuery(businessId, jobId).queryKey });
    void client.resetQueries({ queryKey: query.queryKey });
  }

  /** The saved estimate as it is right now; null once the page is gone or it is refused. */
  async function readNow(): Promise<HeldEstimate | null> {
    const now = await client.fetchQuery(query);
    return isAlive() ? now : null;
  }

  /** An answer takes the place of what was held; text typed since it was sent stays. */
  async function hold(answer: Estimate, previous: Estimate | null, sent?: EstimateForm) {
    // A read asked before the write must not land over it.
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!isAlive()) return;
    client.setQueryData(query.queryKey, { newest: answer, previous });
    text.landed(answer, sent);
  }

  /** Edits the draft the person saw; null when someone else saved it since. */
  async function editOver(from: Estimate, body: EstimateFormBody): Promise<Estimate | null> {
    try {
      return await editDraft(businessId, from, body);
    } catch (error) {
      if (codeOf(error) !== "estimate_changed") throw error;
      // The change may be this same save from before: its answer got lost and it landed late.
      const now = (await readNow())?.newest ?? null;
      return holdsBody(now, body) ? now : null;
    }
  }

  /** Saves over the estimate the typed text started from; null when that one moved. */
  async function saveOver(from: Estimate, sent: EstimateForm, body: EstimateFormBody) {
    const saved = await readNow();
    if (!saved) return null;
    let answer: Estimate | null = null;
    if (holdsBody(saved.newest, body)) answer = saved.newest;
    else if (!hasMoved(saved.newest, from)) answer = await editOver(from, body);
    if (!answer) {
      setNotice({ kind: "conflict" });
      return null;
    }
    await hold(answer, saved.previous, sent);
    return answer;
  }

  /** Saves what is typed; null when it was not saved, and the page says why. */
  async function save(): Promise<Estimate | null> {
    const now = text.typedNow();
    if (!now) return null;
    const body = text.checked(now.form);
    if (!body) return null;
    if (now.base === null) {
      const answer = await keys.withKey(["create", body], (key) =>
        createDraft(businessId, jobId, body, key),
      );
      await hold(answer, null, now.form);
      return answer;
    }
    return saveOver(now.base, now.form, body);
  }

  /** The saved estimate a check may ask about, with nothing left unsaved. */
  async function savedToAsk(): Promise<Estimate | null> {
    if (!text.typedNow()) return base;
    const saved = await save();
    return text.typedNow() ? null : saved;
  }

  const saysChanged = () => setNotice({ kind: "refused", line: t("estimates.refused.changed") });

  const askSend = async () => {
    const isUnchanged = text.typedNow() === null;
    const estimate = await savedToAsk();
    if (!estimate || !isAlive()) return;
    if (isUnchanged) {
      const now = await readNow();
      if (!now) return;
      if (hasMoved(now.newest, estimate)) return saysChanged();
    }
    setCheck({ kind: "send", estimate });
  };

  const confirmSend = async ({ estimate }: EstimateCheck) => {
    // With updatedAt: a send of another saved draft is another action, with its own key.
    const action = ["send", estimate.id, estimate.updatedAt];
    const wasTried = keys.has(action);
    const now = await readNow();
    if (!now) return;
    if (hasMoved(now.newest, estimate)) {
      setCheck(null);
      // The try before landed and only its answer got lost: the page already shows it as sent.
      const isSent = now.newest?.id === estimate.id && now.newest.status === "sent";
      if (!(wasTried && isSent)) saysChanged();
      return;
    }
    const answer = await keys.withKey(action, (key) => sendDraft(businessId, estimate, key));
    await hold(answer, null);
    setCheck(null);
    setRefusedEmail(false);
  };

  const askDecision = async (decision: EstimateDecision) => {
    const estimate = await savedToAsk();
    if (!estimate || !isAlive()) return;
    setWay(null);
    setCheck({ kind: decision, estimate });
  };

  const confirmDecision = async (
    { estimate }: EstimateCheck,
    decision: EstimateDecision,
    how: HandDecisionWay,
  ) => {
    // What the check showed: the API refuses the decision if either moved since.
    const { totalCents, updatedAt } = estimate;
    const body = { decision, how, totalCents, updatedAt };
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

  /** Why it didn't go out. What is typed over a draft stays: a resend is about the version before it. */
  async function explainResend(error: unknown) {
    const refused = resendProblem(codeOf(error));
    if (refused === null) throw error;
    if (refused.readAgain) await client.invalidateQueries({ queryKey: ["jobs"] });
    if (isAlive()) setNotice({ kind: "refused", line: refused.line });
  }

  const resend = async (from: Estimate) => {
    let answer: Estimate;
    try {
      // Another mark or address is another email, with its own key.
      answer = await keys.withKey(["resend", from.id, from.emailFailedAt, email], (key) =>
        resendEmail(businessId, from.id, key),
      );
    } catch (error) {
      return explainResend(error);
    }
    // A read asked before the answer must not land over it.
    await client.cancelQueries({ queryKey: query.queryKey });
    if (!isAlive()) return;
    client.setQueryData<HeldEstimate | null>(query.queryKey, (now) =>
      withVersion(now ?? held, answer),
    );
    // Not "sent": it may wait for tomorrow. Still marked: the banner stays and says it.
    if (emailMark(answer) !== null) return;
    const line = email ? t("estimates.resent", { email }) : t("estimates.resentNoAddress");
    setNotice({ kind: "done", line });
  };

  return {
    root: text.root,
    form,
    problems: text.problems,
    onField: text.onField,
    onLines: text.onLines,
    shown,
    isEditing,
    actions,
    held,
    notice,
    busy,
    refusedEmail,
    /** Something to price: a blank line is dropped on save. */
    hasItems: form.lines.some((line) => !isBlankEstimateLine(line)),
    /** Unsaved text. */
    changed,
    /** The held amounts don't fit the form. */
    amountsStale: changed && pricedAmountsChanged(form, base, rate),
    onSave: () =>
      run(async () => {
        await save();
      }),
    onShowSaved: () =>
      run(async () => {
        const now = await readNow();
        if (!now) return;
        text.drop();
      }),
    onAskSend: () => run(askSend),
    onAskDecision: (decision: EstimateDecision) => run(() => askDecision(decision)),
    /** The version whose email failed or went to an old address (B532). */
    marked,
    canResend,
    onResend: () => {
      if (marked) run(() => resend(marked));
    },
    onRevise: () => {
      if (shown) run(() => revise(shown));
    },
    check: check && {
      ...check,
      way,
      problem,
      canConfirm: !busy && online && (check.kind === "send" || way !== null),
      onWay: setWay,
      onCancel: () => {
        // An answer on its way decides what shows.
        if (!isRunning()) setCheck(null);
      },
      onConfirm: () => {
        const { kind } = check;
        if (kind === "send") run(() => confirmSend(check));
        else if (way) run(() => confirmDecision(check, kind, way));
      },
    },
  };
}
export type EstimateEditor = ReturnType<typeof useEstimateEditor>;
