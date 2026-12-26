// The New job form: the draft, customer lookup, job types, who is free and Create job. Rules live in the
// plain files beside (../form.ts, ../when.ts, ../who.ts, ../send.ts); this only wires them to React.
import {
  businessClock,
  type Calendar,
  type CustomerLookup,
  getCalendar,
  propertyChoices,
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
  lookupPhone,
  markSent,
  startDraft,
  type Who,
  withPhone,
  withSavedRate,
  withStreet,
} from "../form";
import { freeTechsKey } from "../free-techs-read";
import { type OffersState, offersStateOf } from "../offers-state";
import { type PickLoad, type PickRow, tapRow } from "../pick-techs";
import { sentToast } from "../sent-toast";
import { type LaterWhen, withPick } from "../when";
import { dropMissingTech, mainButton, sendTo, withTech, withWho } from "../who";
import { useAddressSuggestions } from "./use-address-suggestions";
import { useCustomerLookup } from "./use-customer-lookup";
import { useDraft } from "./use-draft";
import { useFormFields } from "./use-form-fields";
import { useFreeAt } from "./use-free-at";
import { useJobTypes } from "./use-job-types";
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
  /** Called after the job was created (and given to the tech, if any) and the draft cleared. */
  onCreated: () => void;
  /** Last used business (B80): saved once the job is created. */
  lastBusiness?: { save(businessId: string): Promise<void> } | undefined;
}

/** api.call for the routes Send job uses. */
const callApi: DispatchCall = (route, input) => api.call(route, input as never);

/** Who the job goes to after create, and what the assign answered (overlap or failure). */
export type AssignState =
  | { kind: "tech_busy"; busyJobIds: string[]; calendar: Calendar | undefined }
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

/** The Pick techs step, shown once the job exists. */
export interface PickState {
  ticked: readonly string[];
  /** Under the button: the API's words (400) or no connection. */
  message: string | null;
}

export function useNewJob({
  businessId,
  userId,
  canSeeCustomers,
  canAssign,
  canAccept,
  canList,
  slot,
  fromCustomer: customerCard,
  onCreated,
  lastBusiness,
}: NewJobOptions) {
  const { draft, latest, change, finish, saveFailed } = useDraft({
    userId,
    businessId,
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

  const jobTypes = useJobTypes(businessId);
  const rate = useQuery(savedRateOptions(api.call, { userId, businessId }));
  const savedRate = rate.data ?? null;
  const fields = useFormFields({ draft, change, jobTypes });
  const { jobType, edit, refuse, setBanner } = fields;

  /** Another customer's number also takes out what the last one filled in. */
  const typePhone = useCallback(
    (text: string) => {
      const known = filledFrom.current;
      edit(
        (current) => withPhone(current, text, { known, randomBytes: getRandomBytes }),
        ["phone"],
      );
      const number = lookupPhone(text);
      if (number !== null && number !== known?.phone) filledFrom.current = null;
      // The warning was for the old phone.
      setOpenJob(false);
    },
    [edit],
  );
  const board = useZoneAndTechs({ businessId, userId, canList });
  const { techs, timeZone } = board;
  const can = { canAssign, canAccept, canList };
  const freeAt = useFreeAt({ businessId, who: draft && { draft, can, techs }, jobType });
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
  const addresses = useAddressSuggestions({
    businessId,
    lastAddress: customer?.lastAddress ?? null,
    properties: propertyChoices(draft?.street ?? "", customer),
    onPick: pickAddress,
  });
  const typeStreet = (text: string) => {
    edit((current) => withStreet(current, text), ["address"]);
    addresses.type(text);
  };

  const [assign, setAssign] = useState<AssignState | null>(null);
  const [offers, setOffers] = useState<OffersState | null>(null);
  const [pick, setPick] = useState<PickState | null>(null);
  // Read in land: an offers answer goes under the Pick techs button while that step shows.
  const pickOpen = useRef(false);
  pickOpen.current = pick !== null;
  const pickMessage = useCallback(
    (message: string) => setPick((current) => current && { ...current, message }),
    [],
  );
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
          sentToast.show(outcome.count, { jobId: outcome.jobId, businessId });
          onCreated();
          return;
        case "pick_techs":
          setPick({ ticked: [], message: null });
          return;
        case "no_techs":
        case "offers_offline":
        case "offers_invalid":
        case "offers_failed": {
          const state = offersStateOf(outcome);
          // On Pick techs the ticks stay and Send again sends only the offers.
          if (!pickOpen.current || !state || state.kind === "no_techs") setOffers(state);
          else pickMessage(state.kind === "failed" ? state.message : t("newJob.offline.short"));
          return;
        }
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
    [busyCalendar, onCreated, pickMessage, refuse, setBanner, businessId],
  );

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
  const pickAnotherTech = useCallback(() => void land(flow.closePick()), [flow, land]);

  // Pick techs: the created job's free techs (B145), loaded once the step shows.
  const freeTechs = useQuery({
    queryKey: freeTechsKey(businessId, draft?.id),
    queryFn: async (): Promise<PickLoad> => {
      const load = await flow.loadFreeTechs();
      return load.kind === "loaded"
        ? { status: "loaded", data: load.data, unavailableIds: load.unavailableIds }
        : { status: load.kind };
    },
    enabled: pick !== null,
    gcTime: 0,
  });
  const pickLoad: PickLoad =
    freeTechs.isFetching || !freeTechs.data ? { status: "loading" } : freeTechs.data;
  const reloadTechs = useCallback(() => void freeTechs.refetch(), [freeTechs]);
  const tick = useCallback((row: PickRow) => {
    setPick((current) => current && { message: null, ticked: tapRow(current.ticked, row) });
  }, []);
  const sendPicked = useCallback(() => {
    const ticked = pick?.ticked ?? [];
    if (ticked.length > 0) send.mutate(() => flow.sendPicked([...ticked]));
  }, [flow, pick?.ticked, send]);
  /** The X on Pick techs: no offer, the job stays new, the sheet closes to Today. */
  const closePick = useCallback(() => void land(flow.closePick()), [flow, land]);

  const choose = useCallback((who: Who) => edit((current) => withWho(current, who)), [edit]);
  const pickTech = useCallback(
    (tech: { id: string; name: string }) => edit((current) => withTech(current, tech)),
    [edit],
  );

  const submit = (allowOpenJob = false) => {
    const current = latest.current;
    if (!current || send.isPending) return;
    const type = fields.check(current);
    if (!type) return;
    // Only an answer for the time and length being sent: they may have changed since the last draw.
    const view = freeAt.addTo({ draft: current, can, techs });
    if (mainButton(view).disabled) return;
    setBanner(null);
    // Saved with the draft: with no answer, the job may be made.
    edit(markSent);
    send.mutate(() =>
      flow.send(withSavedRate(current, savedRate), {
        jobType: type,
        can,
        allowOpenJob,
        ...sendTo(view),
      }),
    );
  };

  return {
    ...fields,
    draft,
    savedRate,
    typePhone,
    openJob,
    sending: send.isPending,
    saveFailed,
    zone: { timeZone, failed: board.failed, readAgain: board.readAgain },
    pickTime,
    typeStreet,
    addresses,
    jobTypes,
    customer,
    /** What the Who gets it rules take; null while the draft loads. */
    who: draft && freeAt.addTo({ draft, can, techs }),
    techsLoading: board.techsLoading,
    choose,
    pickTech,
    submit,
    assign,
    assignAnyway,
    retryAssign,
    pickAnotherTech,
    offers,
    pick,
    pickLoad,
    reloadTechs,
    tick,
    sendPicked,
    closePick,
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
