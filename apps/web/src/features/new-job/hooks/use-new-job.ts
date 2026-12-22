// The New job drawer's state: the draft (kept in the tab), job types, the customer lookup,
// address suggestions, the business time zone and Create job. Logic lives in the plain .ts files.
// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer
import { type BusinessActions, type JobType, uuidv7 } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useUserId } from "../../auth";
import { firstBusinessWith, SEARCH_DEBOUNCE_MS, useBusinessDay } from "../../ui";
import { dispatchCall, jobTypesQuery, readCustomer, readSuggestions, splitQuery } from "../api";
import { createDispatch, type SendOutcome } from "../dispatch";
import { clearDraft, readDraft, saveDraft } from "../draft-store";
import {
  emptyDraft,
  type FieldErrors,
  fillFromCustomer,
  fillFromPick,
  formProblems,
  lookupPhone,
  type NewJobDraft,
  problemText,
  whoLine,
  whoOf,
  withAddress,
  withJobType,
} from "../form";

/** Suggestions are asked from this many typed characters (contract `min(3)`). */
const SUGGEST_MIN_LENGTH = 3;
/** Lists the drawer changes: asked again after a job is created. */
const CHANGED_LISTS = [["dashboard"], ["calendar"], ["jobs"]] as const;

/** Outcomes after Create job succeeded. */
export const JOB_EXISTS: ReadonlySet<SendOutcome["kind"]> = new Set([
  "no_techs",
  "dispatch_offline",
  "dispatch_failed",
]);

const tab = (): Storage => sessionStorage;
// Job ids are UUIDv7 (time-ordered rows); the place lookup token is not a record id, so random.
const newSessionToken = () => crypto.randomUUID();

/** The address as asked for suggestions, 250 ms after the last key; none for a picked one. */
function useSuggestText(draft: NewJobDraft): string | null {
  const wanted =
    draft.picked === null && draft.address.trim().length >= SUGGEST_MIN_LENGTH
      ? draft.address.trim()
      : null;
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(wanted), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [wanted]);
  return wanted === null ? null : asked;
}

export function useNewJob({
  businesses,
  onClose,
}: {
  businesses: BusinessActions;
  onClose: () => void;
}) {
  const userId = useUserId() ?? "";
  const businessId = firstBusinessWith(businesses, ["job.create"]) ?? "";
  const held = businesses[businessId] ?? [];
  const can = { canAssign: held.includes("job.assign") };
  const canLookup = held.includes("customer.view");
  // getBusinessSplit is team.manage: without it the Who gets it line shows the time only.
  const canSeeSplit = held.includes("team.manage");
  const client = useQueryClient();

  const [draft, setDraft] = useState<NewJobDraft>(
    () => readDraft(tab(), userId, businessId) ?? emptyDraft(uuidv7()),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  const [sending, setSending] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [sessionToken] = useState(newSessionToken);
  // One flow while the drawer is open: the created job is kept for Try again.
  const dispatch = useMemo(() => createDispatch({ call: dispatchCall, businessId }), [businessId]);

  const update = (next: NewJobDraft) => {
    // The open job warning was for the old phone.
    if (next.phone !== draft.phone && outcome?.kind === "open_job") setOutcome(null);
    setDraft(next);
    setSaveFailed(!saveDraft(tab(), userId, businessId, next));
  };

  const jobTypes = useQuery({
    ...jobTypesQuery(businessId),
    enabled: businessId !== "",
  });
  const jobType: JobType | undefined = jobTypes.data?.find((one) => one.id === draft.jobTypeId);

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
      setSaveFailed(!saveDraft(tab(), userId, businessId, next));
      return next;
    });
  }, [customer, userId, businessId]);

  const suggestText = useSuggestText(draft);
  const suggestions = useQuery({
    queryKey: ["newJob", "suggest", businessId, suggestText],
    queryFn: () => readSuggestions(businessId, suggestText ?? "", sessionToken),
    enabled: suggestText !== null,
  });

  const zone = useBusinessDay(businessId === "" ? null : businessId);
  const split = useQuery({ ...splitQuery(businessId), enabled: canSeeSplit && businessId !== "" });

  const finish = () => {
    clearDraft(tab(), userId, businessId);
    for (const key of CHANGED_LISTS) void client.invalidateQueries({ queryKey: [...key] });
    onClose();
  };

  const show = (next: SendOutcome) => {
    if (next.kind === "sent") return finish();
    // The job exists; only the offer is left. The draft must not make it again.
    if (JOB_EXISTS.has(next.kind)) clearDraft(tab(), userId, businessId);
    if (next.kind === "invalid") setErrors(next.fieldErrors);
    setOutcome(next);
  };

  async function run(step: () => Promise<SendOutcome>) {
    setSending(true);
    try {
      show(await step());
    } finally {
      setSending(false);
    }
  }

  async function submit() {
    const problems = formProblems(draft, jobType, new Date());
    const shown = Object.fromEntries(
      Object.entries(problems).map(([path, problem]) => [path, problemText(problem)]),
    );
    setErrors(shown);
    if (Object.keys(shown).length > 0 || !jobType) return;
    const allowOpenJob = outcome?.kind === "open_job";
    const who = whoOf(draft, can);
    await run(() => dispatch.send({ ...draft, who }, { jobType, allowOpenJob }));
  }

  return {
    businessId,
    draft,
    errors,
    outcome,
    sending,
    saveFailed,
    can,
    jobTypes,
    jobType,
    customer,
    suggestions: suggestText === null ? [] : (suggestions.data ?? []),
    zone,
    whoLine: whoLine({
      draft,
      timeZone: zone.timeZone,
      defaultTechPercent: split.data?.defaultTechPercent ?? null,
    }),
    update,
    setField: <K extends keyof NewJobDraft>(key: K, value: NewJobDraft[K]) =>
      update({ ...draft, [key]: value }),
    /** Another job type starts again from its length (B272). */
    setJobType: (id: string | null) => update(withJobType(draft, id)),
    setAddress: (text: string) => update(withAddress(draft, text)),
    pick: (pick: { text: string; placeId: string }) => update(fillFromPick(draft, pick)),
    setCustomField: (key: string, value: string | boolean) =>
      update({ ...draft, customFields: { ...draft.customFields, [key]: value } }),
    submit: () => void submit(),
    tryAgain: () => void run(dispatch.tryAgain),
    /** Done after an offer note: the job exists, the draft goes. */
    done: finish,
    /** The X and Cancel: once the job exists they close like Done, else the draft stays in the tab. */
    close: () => (outcome && JOB_EXISTS.has(outcome.kind) ? finish() : onClose()),
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
