// The New job form: the draft, customer lookup, job types, who is free and Create job. Rules live in the
// plain files beside (../form.ts, ../when.ts, ../who.ts, ../send.ts); this only wires them to React.
import {
  businessClock,
  type Calendar,
  type CustomerListItem,
  type CustomerLookup,
  foundAddress,
  getCalendar,
  missingPart,
  type PickedTech,
  propertyChoices,
  typedPhone,
} from "@jovi/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getRandomBytes, randomUUID } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage, t } from "../../../i18n";
import { api } from "../../auth";
import { savedRateOptions } from "../../priced";
import { type CustomerParams, draftOnOpen, type SlotParams } from "../assign";
import { knownCustomer } from "../customer-lookup";
import { createDispatchFlow, type DispatchCall, type DispatchOutcome } from "../dispatch-flow";
import {
  fillFromCustomer,
  fillFromPick,
  formProblems,
  isBlankDraft,
  lookupPhone,
  markSent,
  type NewJobDraft,
  NOTHING_SAID,
  type Said,
  startDraft,
  type Who,
  withoutCustomer,
  withPhone,
  withSavedRate,
  withShown,
  withStreet,
} from "../form";
import { type OffersState, offersStateOf } from "../offers-state";
import { sentToast } from "../sent-toast";
import { type LaterWhen, withPick } from "../when";
import { dropMissingTech, isWhoMissing, sendTo, settledDraft, tapped, withWho } from "../who";
import { useAddressSuggestions } from "./use-address-suggestions";
import { useAsked } from "./use-asked";
import { useCustomerLookup } from "./use-customer-lookup";
import { useCustomerSearch } from "./use-customer-search";
import { useDraft } from "./use-draft";
import { useFormFields } from "./use-form-fields";
import { useFreeAt } from "./use-free-at";
import { useJobTypes } from "./use-job-types";
import { useOpenJob } from "./use-open-job";
import { useZoneAndTechs } from "./use-zone-and-techs";

export interface NewJobOptions {
  businessId: string;
  userId: string;
  /** customer.view in this business: only then the phone is looked up. */
  canSeeCustomers: boolean;
  /** job.assign in this business: else a tech kept in the draft is dropped. */
  canAssign: boolean;
  /** job.accept in this business: only then Me shows. */
  canAccept: boolean;
  /** job.view_all in this business: only then there is a list of techs to pick from. */
  canList: boolean;
  /** Opened from a calendar slot (B137): its time and tech replace the draft's, once. */
  slot?: SlotParams | undefined;
  /** Opened from a customer card (B84): its phone, name and address replace the draft's, once. */
  fromCustomer?: CustomerParams | undefined;
  /** Opened from Not finished on Today (B858): the job put aside to go on with. */
  resume?: string | undefined;
  /** Opens empty, and says at once that a customer has a job (B956). */
  isNewLook?: boolean;
  /** Called after the job was created (and given to the tech, if any) and the draft cleared. */
  onCreated: () => void;
  /** Last used business (B80): saved once the job is created. */
  lastBusiness?: { save(businessId: string): Promise<void> } | undefined;
}

/** Kept as the person left them, so what the page fills in goes on following the job type and the customer. */
const ownOf = ({ price, leadSource }: NewJobDraft) => ({ price, leadSource });
const withWhoOf = (draft: NewJobDraft, { who, assignTo, offerTo }: NewJobDraft): NewJobDraft => ({
  ...draft,
  who,
  assignTo,
  offerTo,
});

/** api.call for the routes Send job uses. */
const callApi: DispatchCall = (route, input) => api.call(route, input as never);

/** Who the job goes to after create, and what the assign answered (overlap or failure). */
export type AssignState =
  | { kind: "tech_busy"; busyJobIds: string[]; calendar: Calendar | undefined }
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

export function useNewJob({
  businessId,
  userId,
  canSeeCustomers,
  canAssign,
  canAccept,
  canList,
  slot,
  fromCustomer: customerCard,
  resume,
  isNewLook = false,
  onCreated,
  lastBusiness,
}: NewJobOptions) {
  const { draft, latest, change, finish, finishLater, saveFailed } = useDraft({
    userId,
    businessId,
    resume,
    startsEmpty: isNewLook,
    open: (saved) =>
      draftOnOpen(startDraft(saved, getRandomBytes), {
        slot,
        customer: customerCard,
        canAssign,
        canAccept,
        selfId: userId,
        randomBytes: getRandomBytes,
      }),
  });
  const [openJob, setOpenJob] = useState(false);
  /** Whose name and address were filled in last. */
  const filledFrom = useRef<CustomerLookup | null>(null);
  /** The note and email typed before a number. A kept draft has none: its note may be about that customer. */
  const saidBefore = useRef<Said>(NOTHING_SAID);

  const jobTypes = useJobTypes(businessId);
  const rate = useQuery(savedRateOptions(api.call, { userId, businessId }));
  const savedRate = rate.data ?? null;
  const fields = useFormFields({ draft, change, jobTypes, hasSwitches: isNewLook });
  const { jobType, edit, refuse, setBanner } = fields;

  /** Another customer's number also takes out what the last one filled in. */
  const typePhone = useCallback(
    (text: string) => {
      const known = filledFrom.current;
      const number = lookupPhone(text);
      const old = latest.current;
      if (old && !known && number !== null && lookupPhone(old.phone) === null) {
        saidBefore.current = { notes: old.notes, customerEmail: old.customerEmail };
      }
      // Somebody else: a note or an email about the last one must not go with their job.
      const isOther = known !== null && number !== null && number !== known.phone;
      edit(
        (current) => {
          const next = withPhone(current, text, { known, randomBytes: getRandomBytes });
          return isOther ? { ...next, ...saidBefore.current } : next;
        },
        ["phone"],
      );
      if (number !== null && number !== known?.phone) filledFrom.current = null;
      // The warning was for the old phone.
      setOpenJob(false);
    },
    [edit, latest],
  );
  const board = useZoneAndTechs({ businessId, userId, canList });
  const { techs, timeZone } = board;
  const can = { canAssign, canAccept, canList };
  const viewOf = (current: NewJobDraft) => ({ draft: current, can, techs, timeZone });
  const freeAt = useFreeAt({ businessId, who: draft && viewOf(draft), jobType });
  const isLoaded = draft !== null;
  // The board may answer without a tech kept from a slot or an old draft.
  useEffect(() => {
    if (isLoaded && techs) edit((current) => dropMissingTech(current, techs));
  }, [isLoaded, techs, edit]);

  /** A time from the picker: its wall clock is the business's, stored as UTC. */
  const pickTime = useCallback(
    (when: LaterWhen, picked: Date) => {
      if (!timeZone) return;
      const pick = { when, picked, timeZone, now: new Date() };
      edit((current) => withPick(current, pick), ["scheduledAt"]);
    },
    [timeZone, edit],
  );

  const phone = draft ? lookupPhone(draft.phone) : null;
  const lookup = useCustomerLookup(businessId, phone, canSeeCustomers);
  const customer = knownCustomer({ canSeeCustomers, found: lookup.data, phone });
  // A known customer fills empty name and address, once per phone (F1).
  useEffect(() => {
    if (!customer || filledFrom.current?.phone === customer.phone) return;
    filledFrom.current = customer;
    edit(
      (current) => fillFromCustomer(current, customer),
      customer.lastAddress ? ["address", "customerName"] : [],
    );
  }, [customer, edit]);

  /** A picked address row: the street and, for a suggestion, its placeId (B207). */
  const pickAddress = useCallback(
    (pick: { street: string; placeId: string | null }) =>
      edit((current) => fillFromPick(current, pick), ["address"]),
    [edit],
  );
  const nextJobAt = useOpenJob(businessId, customer, canList && isNewLook);
  const addresses = useAddressSuggestions({
    businessId,
    lastAddress: customer?.lastAddress ?? null,
    properties: propertyChoices(draft?.street ?? "", customer),
    onPick: pickAddress,
  });
  const search = useCustomerSearch({
    businessId,
    canSeeCustomers,
    // A known customer is found already.
    typed: customer
      ? null
      : draft && {
          phone: draft.phone,
          name: draft.customerName,
          address: draft.street,
        },
  });
  const typeWhole = (street: string) => edit((current) => withStreet(current, street), ["address"]);
  /** A chip or a match: their number does the rest, as if it was typed. */
  const pickCustomer = (found: CustomerListItem) => {
    const known = filledFrom.current;
    if (known && known.phone !== found.phone) edit((now) => ({ ...now, ...saidBefore.current }));
    if (search.matches.by === "address") typeWhole(foundAddress(draft?.street ?? "", found));
    typePhone(typedPhone(found.phone));
    // The name was only typed to find them; a customer with none must not keep the one of the last press.
    edit((current) => ({ ...current, customerName: found.name ?? "" }), ["customerName"]);
  };
  /** Their number, name and address go; an address typed by hand stays. */
  const clearCustomer = () => {
    const known = filledFrom.current;
    filledFrom.current = null;
    edit((current) => ({
      ...(known ? withoutCustomer({ ...current, ...saidBefore.current }, known) : current),
      phone: "",
      customerName: "",
    }));
    setOpenJob(false);
  };
  const typeStreet = (text: string) => {
    edit((current) => withStreet(current, text), ["address"]);
    addresses.type(text);
  };

  const [assign, setAssign] = useState<AssignState | null>(null);
  const [offers, setOffers] = useState<OffersState | null>(null);
  const { asked, addAsked, leaveAsked, isTaking, setTaking } = useAsked(businessId, onCreated);
  // Kept for the form's life: after Create job it holds the job and tech, so "anyway" and Try
  // again send only the assign.
  const flow = useMemo(
    () =>
      createDispatchFlow({
        call: callApi,
        newKey: randomUUID,
        businessId,
        selfId: userId,
        ...(lastBusiness ? { lastBusiness } : {}),
        onJobCreated: finish,
      }),
    [businessId, userId, finish, lastBusiness],
  );

  /** The held day's calendar, for the overlap dialog's busy job; none: the short form. */
  const busyCalendar = useCallback(async (): Promise<Calendar | undefined> => {
    const at = draft?.scheduledAt;
    if (!at || !timeZone) return undefined;
    const from = businessClock(new Date(at), timeZone).day;
    const result = await api.call(getCalendar, { query: { businessId, from, days: 1 } });
    return result.ok ? result.value : undefined;
  }, [businessId, draft?.scheduledAt, timeZone]);

  const land = useCallback(
    async (outcome: DispatchOutcome) => {
      switch (outcome.kind) {
        case "created":
        case "closed":
          setAssign(null);
          onCreated();
          return;
        case "offers_sent":
          // The page that waits reads the job, which asks for the same right as the list.
          if (isNewLook && canList) {
            const { jobId, techIds, count, name } = outcome;
            setOffers(null);
            addAsked({ jobId, techIds, count, name });
            return;
          }
          sentToast.show(outcome.count, {
            jobId: outcome.jobId,
            businessId,
            name: outcome.name,
          });
          onCreated();
          return;
        case "no_techs":
        case "offers_offline":
        case "offers_invalid":
        case "offers_failed":
          setOffers(offersStateOf(outcome));
          return;
        case "tech_busy":
          setAssign({ ...outcome, calendar: await busyCalendar().catch(() => undefined) });
          return;
        case "assign_offline":
          setAssign({ kind: "offline" });
          return;
        case "assign_failed":
          setAssign({ kind: "failed", error: outcome.error });
          return;
        case "open_job":
          setOpenJob(true);
          return;
        case "invalid":
          refuse(outcome.fieldErrors);
          return;
        case "offline":
          setBanner(t("newJob.offline"));
          return;
        case "failed":
          setBanner(errorMessage(outcome.error));
          return;
      }
    },
    [busyCalendar, onCreated, refuse, setBanner, businessId, isNewLook, canList, addAsked],
  );

  const isSending = useRef(false);
  /** The draft before "I'll take it" or Decide later was pressed. */
  const whoBefore = useRef<NewJobDraft | null>(null);
  const send = useMutation({
    mutationFn: async (step: () => Promise<DispatchOutcome>) => land(await step()),
    // A throw outside the API call (storage, token): the draft stays, the owner can try again.
    onError: () => setBanner(t("errors.general")),
  });

  /** "Assign to Mike anyway": the same job, allowOverlap true. */
  const assignAnyway = useCallback(() => send.mutate(() => flow.assignAnyway()), [flow, send]);
  /** Try again after an offline assign or offers: only that call, never a second job. */
  const retryAssign = useCallback(() => send.mutate(() => flow.tryAgain()), [flow, send]);
  /** "Pick another tech": New job closes, the job still needs a tech (needs-edan #198). */
  const pickAnotherTech = useCallback(() => {
    // The job still waits for the ones who were asked.
    if (isTaking) setAssign(null);
    else void land(flow.closePick());
  }, [flow, land, isTaking]);
  const askMore = (techs: readonly PickedTech[]) => {
    setTaking(false);
    send.mutate(() => flow.askMore(techs.map(({ id }) => id)));
  };
  const takeAsked = () => {
    setOffers(null);
    setTaking(true);
    send.mutate(() => flow.take());
  };

  const who = draft && freeAt.addTo(viewOf(draft));
  /** The picked choice again goes back to Everyone free. */
  const choose = (next: Who) =>
    edit((current) => withWho(current, current.who === next ? "all" : next));
  const tapTech = (tech: PickedTech) =>
    edit((current) => tapped(freeAt.addTo(viewOf(current)), tech));
  const missing = who && missingPart(formProblems(who.draft, jobType), isWhoMissing(who));

  /** Takes what the page filled in by itself. */
  const shownOf = (current: NewJobDraft) =>
    isNewLook ? withShown(current, { jobType, customer }) : current;
  /** Nothing typed is wrong, so who goes can be asked; else the problems show. */
  const isReady = (): boolean => {
    const current = latest.current && shownOf(latest.current);
    if (!current || !fields.check(current)) return false;
    fields.setErrors({});
    setBanner(null);
    return true;
  };
  const submit = (allowOpenJob = false) => {
    const current = latest.current && shownOf(latest.current);
    // The ref: a second press can come before React draws the first one.
    if (!current || send.isPending || isSending.current) return;
    const type = fields.check(current);
    if (!type) return;
    // Only an answer for the time and length being sent: they may have changed since the last draw.
    const view = freeAt.addTo(viewOf(current));
    if (isWhoMissing(view)) return;
    setBanner(null);
    // The only tech, picked by nobody, is kept too: what is said after the send names them.
    const settled = settledDraft(view);
    // Saved with the draft: with no answer, the job may be made.
    edit((typed) => markSent({ ...settled, ...ownOf(typed) }));
    isSending.current = true;
    send.mutate(() =>
      flow
        .send(withSavedRate(settled, savedRate), {
          jobType: type,
          can,
          allowOpenJob,
          ...sendTo(view),
        })
        .finally(() => {
          isSending.current = false;
          const before = whoBefore.current;
          whoBefore.current = null;
          // The job was not made: the draft is still here.
          if (before) edit((draftNow) => withWhoOf(draftNow, before));
        }),
    );
  };

  /** "I'll take it" or Decide later on Who goes; if it fails, the techs picked before are picked again. */
  const submitAs = (next: Who) => {
    const before = latest.current;
    if (!before || send.isPending || isSending.current) return;
    edit((current) => withWho(current, next));
    submit(openJob);
    if (!isSending.current) edit((current) => withWhoOf(current, before));
    else whoBefore.current = before;
  };

  return {
    ...fields,
    draft: draft && (isTaking ? { ...draft, who: "self" as const } : draft),
    /** The draft with what New job's one page fills in: the type's price, and where they came from. */
    shown: draft && shownOf(draft),
    submitAs,
    isReady,
    asked,
    askMore,
    takeAsked,
    leaveAsked,
    savedRate,
    typePhone,
    openJob,
    /** In the new look: their job that is not over, known before a send; null: none, or not known. */
    nextJobAt,
    sending: send.isPending,
    saveFailed,
    zone: { timeZone, failed: board.failed, readAgain: board.readAgain },
    pickTime,
    typeStreet,
    addresses,
    jobTypes,
    customer,
    /** The number is whole and its customer is being read. */
    isLookingUp: lookup.isFetching,
    ...search,
    pickCustomer,
    clearCustomer,
    canSeeCustomers,
    /** A full number nobody has. */
    isNewCustomer: canSeeCustomers && phone !== null && lookup.data === null,
    /** What the Who gets it rules take; null while the draft loads. */
    who,
    /** The first part the job still needs. */
    missing,
    isBlank: draft === null || isBlankDraft(draft),
    finishLater,
    /** Throw it away: nothing of it stays on the phone. */
    discard: finish,
    techsLoading: board.techsLoading,
    /** Whose team Who goes shows, and whose own row is last. */
    team: { businessId, userId, canList, userName: board.ownName },
    choose,
    tapTech,
    submit,
    assign,
    assignAnyway,
    retryAssign,
    pickAnotherTech,
    offers,
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
