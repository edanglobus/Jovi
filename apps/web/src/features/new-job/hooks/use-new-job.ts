// The New job drawer's state: the draft (kept in the tab), job types, the customer lookup,
// who is free, the business time zone and Create job. Logic lives in the plain .ts files.
// Specs: agent-os/specs/2026-12-23-0017-web-new-job-short, 2026-12-27-1120-new-job-any-order
import {
  type BusinessActions,
  type CustomerListItem,
  codeOf,
  customerAddresses,
  hasMoreProblem,
  hasMoreValue,
  isGoneCode,
  isOwners,
  isRefused,
  type JobType,
  type MissingPart,
  missingPart,
  taxRateText,
  unlessRefused,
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
  taxRateReadQuery,
  useBusinessDay,
} from "../../ui";
import { dispatchCall, jobTypesQuery, splitQuery, teamQuery } from "../api";
import { createDispatch, type SendOutcome } from "../dispatch";
import { clearDraft, readDraft, saveDraft } from "../draft-store";
import {
  aboutPhone,
  changedPaths,
  emptyDraft,
  type FieldErrors,
  fillFromPick,
  formProblems,
  hasTyped,
  lookupPhone,
  type NewJobDraft,
  NOTHING_SAID,
  problemText,
  type Said,
  withAddress,
  withCustomer,
  withFilled,
  withFound,
  withJobType,
  withOtherNumber,
  withoutCustomer,
  withPickedType,
  withShown,
  withSlot,
} from "../form";
import { isMade, type LateJob, lateJob } from "../outcome";
import { type WhoPick, withWho } from "../who";
import { useCustomer } from "./use-customer";
import { useCustomerSearch } from "./use-customer-search";
import { useWho } from "./use-who";

/** Lists the drawer changes: asked again after a job is created. "jobs" holds the calendar too. */
const CHANGED_LISTS = [["dashboard"], ["jobs"], ["customers"]] as const;

const tab = (): Storage => sessionStorage;
const isRefusal = (error: unknown) => isGoneCode(codeOf(error));
/** What New job is opened for; neither is a plain opening. */
type OpenedFor = {
  customer?: NewJobCustomer | undefined;
  slot?: NewJobSlot | undefined;
  /** Undo: where the job that comes back was. */
  businessId?: string | undefined;
};

/** Works in the customer's or slot's business; without `job.create` there, the opening is a plain one. */
export function openingFor(businesses: BusinessActions, asked: OpenedFor) {
  const allowed = <T extends { businessId: string }>(one: T | undefined): T | null =>
    one && businesses[one.businessId]?.includes("job.create") ? one : null;
  const customer = allowed(asked.customer);
  const slot = allowed(asked.slot);
  const businessId =
    (customer ?? slot ?? allowed(asked.businessId ? { businessId: asked.businessId } : undefined))
      ?.businessId ??
    firstBusinessWith(businesses, ["job.create"]) ??
    "";
  return { businessId, customer, slot };
}

type MyBusinesses = Awaited<ReturnType<typeof myBusinessesQuery.queryFn>>;

type Saved = "none" | "saved" | "refused";

/** An opening for a customer or a time starts empty but for them (B956). */
const keptFor = (
  kept: NewJobDraft | null,
  { customer, slot }: ReturnType<typeof openingFor>,
  clears: boolean,
) => (clears && (customer || slot) ? null : kept);

function openDraft(
  kept: NewJobDraft | null,
  { customer, slot }: ReturnType<typeof openingFor>,
  caller: Parameters<typeof withSlot>[2],
  isOnePage: boolean,
) {
  const saved: Saved = kept && !customer && !slot ? "saved" : "none";
  let draft = kept ?? emptyDraft(uuidv7());
  if (customer) draft = withCustomer(draft, customer);
  if (slot) draft = withSlot(draft, slot, caller);
  // Other time was open with none picked yet.
  if (isOnePage && draft.scheduledAt === null) draft = { ...draft, when: "now" };
  return { draft, saved };
}

export function useNewJob({
  businesses,
  customer: openedForCustomer,
  slot: openedFromSlot,
  businessId: openedIn,
  clears = false,
  onClose,
  onCleared,
  onLate,
}: OpenedFor & {
  businesses: BusinessActions;
  /** Closing takes what was typed away (B956); else it stays for the next time. */
  clears?: boolean;
  onClose: () => void;
  /** Something typed went with the close; `bringBack` keeps it for the next opening and answers its business. */
  onCleared?: ((bringBack: () => string) => void) | undefined;
  /** A send failed after the business changed and this form went (B519). */
  onLate: (late: LateJob) => void;
}) {
  const userId = useUserId() ?? "";
  const opening = openingFor(businesses, {
    customer: openedForCustomer,
    slot: openedFromSlot,
    businessId: openedIn,
  });
  const { businessId } = opening;
  const held = businesses[businessId] ?? [];
  const canLookup = held.includes("customer.view");
  // getBusinessSplit is team.manage: without it there is no tech share line.
  const canSeeSplit = held.includes("team.manage");
  const client = useQueryClient();

  const [opened] = useState(() =>
    openDraft(
      keptFor(readDraft(tab(), userId, businessId), opening, clears),
      opening,
      { userId, canAccept: held.includes("job.accept") },
      clears,
    ),
  );
  const [draft, setDraft] = useState<NewJobDraft>(opened.draft);
  // A kept one was typed by this person too.
  const [start] = useState(() => (opened.saved === "saved" ? emptyDraft("") : opened.draft));
  const [saved, setSaved] = useState<Saved>(opened.saved);
  /** Only looked at so far: closing now must leave the kept draft without the slot. */
  const isSlotOnly = useRef(opening.slot !== null);
  const [refused, setRefused] = useState<{ errors: FieldErrors; draft: NewJobDraft } | null>(null);
  // A problem goes with the first change of its field, also when the lookup fills it.
  const fixed = refused ? changedPaths(refused.draft, draft) : [];
  const errors: FieldErrors = Object.fromEntries(
    Object.entries(refused?.errors ?? {}).filter(([path]) => !fixed.includes(path)),
  );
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
  // Price shows by itself.
  const { price: _price, ...moreValues } = draft;
  const hasMore = hasMoreValue(moreValues);
  const moreOpen = morePressed ?? hasMore;

  /** A made job's draft is gone for good: keeping it would offer to make that job again. */
  const keep = (next: NewJobDraft) => {
    if (!jobExists) setSaved(saveDraft(tab(), userId, businessId, next) ? "saved" : "refused");
  };
  /** The note and email typed before a number. A kept draft has none: its note may be about that customer. */
  const saidBefore = useRef<Said>(NOTHING_SAID);
  const about = useRef(aboutPhone(draft));
  const setAbout = (phone: string | null) => {
    if (about.current === null) saidBefore.current = { notes: draft.notes, email: draft.email };
    about.current = phone;
  };
  /** What the person changed. */
  const update = (changed: NewJobDraft) => {
    const number = lookupPhone(changed.phone);
    const isOther = number !== null && number !== about.current;
    const isOver = clears && isOther && about.current !== null && draft.filled.length > 0;
    if (isOther) setAbout(number);
    if (isOver) return apply(withOtherNumber(draft, changed.phone, saidBefore.current));
    apply(withFilled(draft, changed, customer));
  };
  const apply = (next: NewJobDraft) => {
    // The open job warning was for the old phone.
    if (next.phone !== draft.phone && outcome?.kind === "open_job") setOutcome(null);
    // Emptying its last field must not close the part under the person's hands.
    if (moreOpen) setMorePressed(true);
    isSlotOnly.current = false;
    setDraft(next);
    keep(next);
  };

  const { customer, isLooking } = useCustomer({
    canLookup,
    draft,
    setDraft,
    setSaved,
    isSlotOnly,
    userId,
    businessId,
  });

  const search = useCustomerSearch({
    businessId,
    canLookup,
    // A known customer is found already.
    typed: customer
      ? null
      : { phone: draft.phone, name: draft.customerName, address: draft.address },
  });

  /** What shows is what is sent. */
  const shown = clears ? withShown(draft, { jobType, customer }) : draft;

  const zone = useBusinessDay(businessId === "" ? null : businessId);
  const split = useQuery({ ...splitQuery(businessId), enabled: canSeeSplit && businessId !== "" });
  const rate = useQuery({
    ...taxRateReadQuery(businessId),
    enabled: businessId !== "" && held.includes("job.close"),
  });
  const savedRate = unlessRefused(rate.data) ?? null;
  const who = useWho({ businessId, held, userId, draft, jobType });
  const { takerId } = who;
  const asksTeam = canSeeSplit && takerId !== null;
  const team = useQuery({ ...teamQuery(businessId), enabled: asksTeam });
  /** The line under the price; null: none. A team that can't be read shows the percent. */
  const shareLine = (): string | null => {
    if (asksTeam && team.isPending) return null;
    if (asksTeam && isOwners(team.data ?? [], takerId)) return t("jobs.share.noSplit");
    // A read that is off still answers from memory.
    const percent = canSeeSplit ? split.data?.defaultTechPercent : undefined;
    return percent === undefined ? null : t("newJob.techShare", { percent });
  };

  // Only the lookup's own refusal says the customer may not be seen, so any other one asks it again.
  const lookAgain = useCallback(() => {
    for (const read of ["lookup", "latestCustomers"])
      void client.invalidateQueries({ queryKey: ["newJob", read, businessId] });
  }, [client, businessId]);
  // Which ones, not only whether: one more refusal asks it again too.
  const refusedReads = [
    who.isRefused,
    isRefused(rate.data),
    ...[jobTypes, split, team, zone, search].map(({ error }) => isRefusal(error)),
  ]
    .flatMap((refused, at) => (refused ? [at] : []))
    .join();
  useEffect(() => {
    if (refusedReads !== "") lookAgain();
  }, [refusedReads, lookAgain]);

  const readListsAgain = () => {
    for (const key of CHANGED_LISTS) void client.invalidateQueries({ queryKey: [...key] });
  };
  const finish = () => {
    clearDraft(tab(), userId, businessId);
    readListsAgain();
    onClose();
  };

  const refuse = (problems: FieldErrors, isWhoSaid = false) => {
    setRefused({ errors: problems, draft });
    if (Object.keys(problems).length === 0 && (isWhoSaid || !who.isMissing)) return;
    const { quotedPriceCents: _price, ...inMore } = problems;
    if (hasMoreProblem(inMore)) setMorePressed(true);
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

  /** The job was not made: who was picked before the press is picked again. Create anyway repeats the press. */
  const pickAgain = (next: SendOutcome, before: WhoPick) => {
    if (isGone.current || isMade(next) || next.kind === "sent" || next.kind === "open_job") return;
    setDraft((current) => {
      const back = { ...current, ...before };
      saveDraft(tab(), userId, businessId, back);
      return back;
    });
  };

  async function run(step: () => Promise<SendOutcome>): Promise<SendOutcome | undefined> {
    if (isSending.current) return undefined;
    isSending.current = true;
    setSending(true);
    try {
      const next = await step();
      show(next);
      return next;
    } finally {
      isSending.current = false;
      setSending(false);
    }
  }

  /** What the main button asks for next; null: the job can be sent. */
  const missing: MissingPart | null = missingPart(
    formProblems(draft, jobType, new Date()),
    who.isMissing,
  );

  /** `pick`: Decide later and I'll take it say who goes with the same press (B1036). */
  function submit(pick?: WhoPick) {
    const problems = formProblems(draft, jobType, new Date());
    refuse(
      Object.fromEntries(
        Object.entries(problems).map(([path, problem]) => [path, problemText(problem)]),
      ),
      pick !== undefined,
    );
    if (Object.keys(problems).length > 0 || !jobType || (who.isMissing && !pick)) return;
    const { who: before, techId, techIds } = draft;
    if (pick) update({ ...draft, ...pick });
    const allowOpenJob = outcome?.kind === "open_job";
    const sent = run(() =>
      dispatch.send(
        { ...shown, ...(pick ?? who.pick) },
        { jobType, allowOpenJob, savedRate, ...who.sendTo },
      ),
    );
    if (pick) void sent.then((next) => next && pickAgain(next, { who: before, techId, techIds }));
  }

  /** X, Escape, outside and Cancel. */
  const leave = () => {
    if (clears) {
      clearDraft(tab(), userId, businessId);
      if (hasTyped(start, draft)) {
        onCleared?.(() => {
          saveDraft(tab(), userId, businessId, draft);
          return businessId;
        });
      }
    }
    onClose();
  };

  /** Not while a send is on its way: its answer would have no one to tell. */
  const whenIdle = (leave: () => void) => () => {
    if (!isSending.current) leave();
  };

  return {
    businessId,
    /** `customer.view`: without it nobody is searched for. */
    canLookup,
    /** The typed number is being looked up. */
    isLooking,
    draft,
    /** With the price and the source that filled themselves in. */
    shown,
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
    shareLine: shareLine(),
    /** The Tax field: what is typed, else the business's saved rate. */
    tax: draft.tax ?? taxRateText(savedRate),
    more: { open: moreOpen, hasValue: hasMore, setOpen: setMorePressed },
    update,
    setField: <K extends keyof NewJobDraft>(key: K, value: NewJobDraft[K]) =>
      update({ ...draft, [key]: value }),
    /** Another job type starts again from its length (B272). */
    setJobType: (id: string | null) => {
      const next = withJobType(draft, id);
      const type = jobTypes.data?.find((one) => one.id === id);
      update(clears ? withPickedType(next, type) : next);
    },
    setAddress: (text: string) => update(withAddress(draft, text)),
    pick: (pick: { text: string; placeId: string }) => update(fillFromPick(draft, pick)),
    setCustomField: (key: string, value: string | boolean) =>
      update({ ...draft, customFields: { ...draft.customFields, [key]: value } }),
    setWho: (pick: WhoPick) => update({ ...draft, ...pick }),
    latest: search.latest,
    matches: search.matches,
    /** Several to pick from, so none was filled in. */
    addresses: draft.address === "" ? customerAddresses(customer) : [],
    pickCustomer: (found: CustomerListItem) => {
      const last = about.current;
      setAbout(found.phone);
      const isByAddress = search.matches.by === "address";
      apply(withFound(draft, found, { about: last, before: saidBefore.current, isByAddress }));
    },
    clearCustomer: () => {
      about.current = null;
      apply(withoutCustomer(draft, saidBefore.current));
    },
    missing,
    submit: () => submit(),
    decideLater: () => submit(withWho("none")),
    takeIt: () => submit(withWho("me")),
    tryAgain: () => void run(dispatch.tryAgain),
    assignAnyway: () => void run(dispatch.assignAnyway),
    /** Done after a note about the made job: the draft goes. */
    done: whenIdle(finish),
    /** Once the job exists they close like Done. */
    close: whenIdle(jobExists ? finish : leave),
    /** "Draft saved" would promise that it waits. */
    clears,
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
