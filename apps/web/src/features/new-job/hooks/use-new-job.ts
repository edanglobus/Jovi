// The New job drawer's state: the draft (kept in the tab), job types, the customer lookup,
// who is free, the business time zone and Create job. Logic lives in the plain .ts files.
// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short
import {
  type BusinessActions,
  codeOf,
  hasMoreProblem,
  hasMoreValue,
  isGoneCode,
  type JobType,
  uuidv7,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "../../../i18n";
import { useUserId } from "../../auth";
import {
  firstBusinessWith,
  myBusinessesQuery,
  type NewJobCustomer,
  type NewJobSlot,
  useBusinessDay,
} from "../../ui";
import { dispatchCall, jobTypesQuery, readCustomer, splitQuery } from "../api";
import { createDispatch, type SendOutcome } from "../dispatch";
import { clearDraft, readDraft, saveDraft } from "../draft-store";
import {
  changedPaths,
  emptyDraft,
  type FieldErrors,
  fillFromCustomer,
  fillFromPick,
  formProblems,
  lookupPhone,
  type NewJobDraft,
  problemText,
  withAddress,
  withCustomer,
  withFilled,
  withJobType,
  withoutFilled,
  withSlot,
} from "../form";
import { isMade, type LateJob, lateJob } from "../outcome";
import { useWho } from "./use-who";

/** Lists the drawer changes: asked again after a job is created. "jobs" holds the calendar too. */
const CHANGED_LISTS = [["dashboard"], ["jobs"], ["customers"]] as const;

const tab = (): Storage => sessionStorage;
const isRefusal = (error: unknown) => isGoneCode(codeOf(error));
/** Without the action the lookup is off, so it never answers with a refusal. */
const isHiddenFrom = (canLookup: boolean, error: unknown) => !canLookup || isRefusal(error);
/** What New job is opened for; neither is a plain opening. */
type OpenedFor = { customer?: NewJobCustomer | undefined; slot?: NewJobSlot | undefined };

/** Works in the customer's or slot's business; without `job.create` there, the opening is a plain one. */
export function openingFor(businesses: BusinessActions, asked: OpenedFor) {
  const allowed = <T extends { businessId: string }>(one: T | undefined): T | null =>
    one && businesses[one.businessId]?.includes("job.create") ? one : null;
  const customer = allowed(asked.customer);
  const slot = allowed(asked.slot);
  const businessId =
    (customer ?? slot)?.businessId ?? firstBusinessWith(businesses, ["job.create"]) ?? "";
  return { businessId, customer, slot };
}

type MyBusinesses = Awaited<ReturnType<typeof myBusinessesQuery.queryFn>>;

type Saved = "none" | "saved" | "refused";

function openDraft(
  kept: NewJobDraft | null,
  { customer, slot }: ReturnType<typeof openingFor>,
  caller: Parameters<typeof withSlot>[2],
) {
  const saved: Saved = kept && !customer && !slot ? "saved" : "none";
  let draft = kept ?? emptyDraft(uuidv7());
  if (customer) draft = withCustomer(draft, customer);
  if (slot) draft = withSlot(draft, slot, caller);
  return { draft, saved };
}

export function useNewJob({
  businesses,
  customer: openedForCustomer,
  slot: openedFromSlot,
  onClose,
  onLate,
}: OpenedFor & {
  businesses: BusinessActions;
  onClose: () => void;
  /** A send failed after the business changed and this form went (B519). */
  onLate: (late: LateJob) => void;
}) {
  const userId = useUserId() ?? "";
  const opening = openingFor(businesses, { customer: openedForCustomer, slot: openedFromSlot });
  const { businessId } = opening;
  const held = businesses[businessId] ?? [];
  const canLookup = held.includes("customer.view");
  // getBusinessSplit is team.manage: without it there is no tech share line.
  const canSeeSplit = held.includes("team.manage");
  const client = useQueryClient();

  const [opened] = useState(() =>
    openDraft(readDraft(tab(), userId, businessId), opening, {
      userId,
      canAccept: held.includes("job.accept"),
    }),
  );
  const [draft, setDraft] = useState<NewJobDraft>(opened.draft);
  const [saved, setSaved] = useState<Saved>(opened.saved);
  /** Only looked at so far: closing now must leave the kept draft without the slot. */
  const isSlotOnly = useRef(opening.slot !== null);
  const [errors, setErrors] = useState<FieldErrors>({});
  /** Counts the refused sends, so the form can go to the first problem each time. */
  const [refusals, setRefusals] = useState(0);
  /** null: not pressed yet, so it is open only with something typed in it. */
  const [morePressed, setMorePressed] = useState<boolean | null>(null);
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  const [sending, setSending] = useState(false);
  // State comes too late for the second of two quick presses.
  const isSending = useRef(false);
  const isGone = useRef(false);
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
    };
  }, []);
  // One flow while the drawer is open: the created job is kept for Try again.
  const dispatch = useMemo(
    () => createDispatch({ call: dispatchCall, businessId, newKey: () => crypto.randomUUID() }),
    [businessId],
  );
  const jobExists = isMade(outcome);

  const jobTypes = useQuery({ ...jobTypesQuery(businessId), enabled: businessId !== "" });
  const jobType: JobType | undefined = jobTypes.data?.find((one) => one.id === draft.jobTypeId);
  const hasMore = hasMoreValue(draft, jobType);
  const moreOpen = morePressed ?? hasMore;

  /** A made job's draft is gone for good: keeping it would offer to make that job again. */
  const keep = (next: NewJobDraft) => {
    if (!jobExists) setSaved(saveDraft(tab(), userId, businessId, next) ? "saved" : "refused");
  };
  const update = (changed: NewJobDraft) => {
    const next = withFilled(draft, changed, customer);
    // The open job warning was for the old phone.
    if (next.phone !== draft.phone && outcome?.kind === "open_job") setOutcome(null);
    // Emptying its last field must not close the part under the person's hands.
    if (moreOpen) setMorePressed(true);
    isSlotOnly.current = false;
    // A problem goes with the first change of its field; the next send checks again.
    const fixed = changedPaths(draft, next);
    if (fixed.some((path) => path in errors)) {
      setErrors(
        Object.fromEntries(Object.entries(errors).filter(([path]) => !fixed.includes(path))),
      );
    }
    setDraft(next);
    keep(next);
  };

  const phone = lookupPhone(draft.phone);
  const lookup = useQuery({
    queryKey: ["newJob", "lookup", businessId, phone],
    queryFn: () => readCustomer(businessId, phone ?? ""),
    enabled: canLookup && phone !== null,
  });
  const customer = phone !== null && canLookup ? (lookup.data ?? null) : null;
  // Fill once per looked-up customer, so clearing a filled field is not undone.
  const filledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!customer || filledFor.current === customer.id) return;
    filledFor.current = customer.id;
    setDraft((current) => {
      const next = fillFromCustomer(current, customer);
      if (!isSlotOnly.current) {
        setSaved(saveDraft(tab(), userId, businessId, next) ? "saved" : "refused");
      }
      return next;
    });
  }, [customer, userId, businessId]);

  // The customer may no longer be seen (B700). Set during render, so no draw shows the name.
  const [forgotten, setForgotten] = useState(0);
  if (isHiddenFrom(canLookup, lookup.error) && draft.filled.length > 0) {
    setDraft(withoutFilled(draft));
    setForgotten(forgotten + 1);
  }
  useEffect(() => {
    // Not by the error: with the phone gone too, the lookup is off before this runs.
    if (forgotten === 0) return;
    filledFor.current = null;
    // The saved one, not the form's: a slot only looked at is not in it.
    const kept = readDraft(tab(), userId, businessId);
    if (kept) saveDraft(tab(), userId, businessId, withoutFilled(kept));
  }, [forgotten, userId, businessId]);

  const zone = useBusinessDay(businessId === "" ? null : businessId);
  const split = useQuery({ ...splitQuery(businessId), enabled: canSeeSplit && businessId !== "" });
  const who = useWho({ businessId, held, userId, draft, jobType });

  // Only the lookup's own refusal says the customer may not be seen, so any other one asks it again.
  const lookAgain = useCallback(
    () => void client.invalidateQueries({ queryKey: ["newJob", "lookup", businessId] }),
    [client, businessId],
  );
  const isRefusedElsewhere =
    who.isRefused || [jobTypes, split, zone].some(({ error }) => isRefusal(error));
  useEffect(() => {
    if (isRefusedElsewhere) lookAgain();
  }, [isRefusedElsewhere, lookAgain]);

  const readListsAgain = () => {
    for (const key of CHANGED_LISTS) void client.invalidateQueries({ queryKey: [...key] });
  };
  const finish = () => {
    clearDraft(tab(), userId, businessId);
    readListsAgain();
    onClose();
  };

  const refuse = (problems: FieldErrors) => {
    setErrors(problems);
    if (Object.keys(problems).length === 0) return;
    if (hasMoreProblem(problems, jobType)) setMorePressed(true);
    setRefusals((count) => count + 1);
  };

  const tellThePage = (next: SendOutcome) => {
    if (isMade(next)) readListsAgain();
    const known = client.getQueryData<MyBusinesses>(myBusinessesQuery.queryKey);
    onLate(
      lateJob(next, {
        id: draft.id,
        type: jobType?.name ?? t("newJob.title"),
        number: dispatch.madeNumber(),
        business: known?.businesses.find((one) => one.id === businessId)?.name,
        who: who.who,
      }),
    );
  };

  const show = (next: SendOutcome) => {
    if (next.kind === "sent") return finish();
    // The job exists; only its next step is left. The draft must not make it again.
    if (isMade(next)) clearDraft(tab(), userId, businessId);
    if (isGone.current) return tellThePage(next);
    if (next.kind === "invalid") refuse(next.fieldErrors);
    if (next.kind === "failed" || next.kind === "dispatch_failed") lookAgain();
    setOutcome(next);
  };

  async function run(step: () => Promise<SendOutcome>) {
    if (isSending.current) return;
    isSending.current = true;
    setSending(true);
    try {
      show(await step());
    } finally {
      isSending.current = false;
      setSending(false);
    }
  }

  function submit() {
    const problems = formProblems(draft, jobType, new Date());
    refuse(
      Object.fromEntries(
        Object.entries(problems).map(([path, problem]) => [path, problemText(problem)]),
      ),
    );
    if (Object.keys(problems).length > 0 || !jobType) return;
    const allowOpenJob = outcome?.kind === "open_job";
    void run(() =>
      dispatch.send({ ...draft, who: who.who }, { jobType, allowOpenJob, ...who.sendTo }),
    );
  }

  /** Not while a send is on its way: its answer would have no one to tell. */
  const whenIdle = (leave: () => void) => () => {
    if (!isSending.current) leave();
  };

  return {
    businessId,
    draft,
    errors,
    refusals,
    outcome,
    jobExists,
    sending,
    saved,
    jobTypes,
    jobType,
    customer,
    zone,
    who,
    // A read that is off still answers from memory.
    techPercent: canSeeSplit ? (split.data?.defaultTechPercent ?? null) : null,
    more: { open: moreOpen, hasValue: hasMore, setOpen: setMorePressed },
    update,
    setField: <K extends keyof NewJobDraft>(key: K, value: NewJobDraft[K]) =>
      update({ ...draft, [key]: value }),
    /** Another job type starts again from its length (B272). */
    setJobType: (id: string) => update(withJobType(draft, id)),
    setAddress: (text: string) => update(withAddress(draft, text)),
    pick: (pick: { text: string; placeId: string }) => update(fillFromPick(draft, pick)),
    setCustomField: (key: string, value: string | boolean) =>
      update({ ...draft, customFields: { ...draft.customFields, [key]: value } }),
    submit,
    tryAgain: () => void run(dispatch.tryAgain),
    assignAnyway: () => void run(dispatch.assignAnyway),
    /** Done after a note about the made job: the draft goes. */
    done: whenIdle(finish),
    /** X, Escape and Cancel: once the job exists they close like Done, else the draft stays. */
    close: whenIdle(jobExists ? finish : onClose),
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
