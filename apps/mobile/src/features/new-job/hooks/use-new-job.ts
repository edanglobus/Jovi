// The New job form: the draft (saved on the device as it is typed), customer lookup, job types
// and Create job. Rules live in ../form.ts and ../send.ts; this only wires them to React.
import { businessClock, type Calendar, getCalendar, type JobType } from "@jovi/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getRandomBytes } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage, t } from "../../../i18n";
import { api, deviceStorage } from "../../auth";
import { type CustomerParams, clearTech, draftOnOpen, type SlotParams } from "../assign";
import { createDispatchFlow, type DispatchCall, type DispatchOutcome } from "../dispatch-flow";
import { createDraftSaver } from "../draft-saver";
import { createDraftStore } from "../draft-store";
import {
  type FieldErrors,
  fillFromCustomer,
  fillFromPick,
  formProblems,
  lookupPhone,
  type NewJobDraft,
  startDraft,
  type Who,
  withJobType,
} from "../form";
import { freeTechsKey } from "../free-techs-read";
import { type PickLoad, type PickRow, tapRow } from "../pick-techs";
import { sentToast } from "../sent-toast";
import { chooseNow, scheduledAtFromPick } from "../when";
import { withWho } from "../who";
import { isSignedIn } from "./app-drafts";
import { useBusinessTimeZone } from "./use-business-time-zone";
import { useCustomerLookup } from "./use-customer-lookup";
import { useJobTypes } from "./use-job-types";

/** Wait this long after the last change before saving the draft. */
const SAVE_DELAY_MS = 500;

/** Which error paths a draft key clears when it changes. */
const pathsOf = (key: keyof NewJobDraft): string[] =>
  key === "street" || key === "aptNote"
    ? ["address"]
    : key === "price"
      ? ["quotedPriceCents"]
      : key === "when"
        ? ["scheduledAt"]
        : [key];

export interface NewJobOptions {
  businessId: string;
  userId: string;
  /** customer.view in this business: only then the phone is looked up. */
  canSeeCustomers: boolean;
  /** job.assign in this business: else a tech kept in the draft is dropped. */
  canAssign: boolean;
  /** job.accept in this business: only then "I'll take it" shows. */
  canAccept: boolean;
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

/** The job exists, but the offers did not go out (Send to all). */
export type OffersState =
  | { kind: "no_techs" }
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
  slot,
  fromCustomer,
  onCreated,
  lastBusiness,
}: NewJobOptions) {
  // The screen keys this hook's component by person and business, so these never change in place.
  const store = useMemo(
    () => createDraftStore(deviceStorage, userId, businessId, Date.now, () => isSignedIn(userId)),
    [userId, businessId],
  );
  const saver = useMemo(() => createDraftSaver(store), [store]);
  const [draft, setDraft] = useState<NewJobDraft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [openJob, setOpenJob] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const latest = useRef<NewJobDraft | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filledFor = useRef<string | null>(null);
  // The slot and customer are read once, when the form opens.
  const openedFrom = useRef({ slot, customer: fromCustomer, canAssign, canAccept });

  // The saved draft comes back; none: a new one with its own job id.
  useEffect(() => {
    let live = true;
    // Storage that can't be read starts an empty draft: the form must still open.
    const saved = store.load().catch(() => null);
    void saved.then((found) => {
      if (!live) return;
      const base = startDraft(found, getRandomBytes);
      const start = draftOnOpen(base, openedFrom.current);
      latest.current = start;
      setDraft(start);
    });
    return () => {
      live = false;
    };
  }, [store]);

  // Saves run one at a time and stop once the job is created (draft-saver.ts). A failed write
  // (locked keychain) shows under the button instead of "Draft saved".
  const saveNow = useCallback(
    (next: NewJobDraft) => {
      if (saver.done) return;
      void saver.save(next).then((saved) => setSaveFailed(!saved));
    },
    [saver],
  );

  const saveSoon = useCallback(
    (next: NewJobDraft) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveNow(next), SAVE_DELAY_MS);
    },
    [saveNow],
  );

  // Leaving the sheet saves at once, so a draft typed just before closing is kept.
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (latest.current) saveNow(latest.current);
    },
    [saveNow],
  );

  const update = useCallback(
    <K extends keyof NewJobDraft>(key: K, value: NewJobDraft[K]) => {
      setDraft((current) => {
        if (!current) return current;
        const next = { ...current, [key]: value };
        latest.current = next;
        saveSoon(next);
        return next;
      });
      setErrors((current) => {
        const next = { ...current };
        for (const path of pathsOf(key)) delete next[path];
        return next;
      });
      if (key === "phone") setOpenJob(false);
    },
    [saveSoon],
  );

  const setCustomField = useCallback(
    (fieldKey: string, value: string | boolean) => {
      setDraft((current) => {
        if (!current) return current;
        const next = { ...current, customFields: { ...current.customFields, [fieldKey]: value } };
        latest.current = next;
        saveSoon(next);
        return next;
      });
      setErrors((current) => {
        const next = { ...current };
        delete next[`customFields.${fieldKey}`];
        return next;
      });
    },
    [saveSoon],
  );

  const timeZone = useBusinessTimeZone(businessId);

  /** "Now": the picked time is dropped and never sent. */
  const pickNow = useCallback(() => {
    setDraft((current) => {
      if (!current) return current;
      const next = chooseNow(current);
      latest.current = next;
      saveSoon(next);
      return next;
    });
    setErrors((current) => {
      const next = { ...current };
      for (const path of pathsOf("when")) delete next[path];
      return next;
    });
  }, [saveSoon]);

  /** A picked address row: the street and, for a suggestion, its placeId (B207). */
  const pickAddress = useCallback(
    (pick: { street: string; placeId: string | null }) => {
      setDraft((current) => {
        if (!current) return current;
        const next = fillFromPick(current, pick);
        latest.current = next;
        saveSoon(next);
        return next;
      });
      setErrors((current) => {
        const next = { ...current };
        for (const path of pathsOf("street")) delete next[path];
        return next;
      });
    },
    [saveSoon],
  );

  /** Another job type: its fields and its length start again (design N.1). */
  const pickJobType = useCallback(
    (jobTypeId: string | null) => {
      setDraft((current) => {
        if (!current) return current;
        const next = withJobType(current, jobTypeId);
        latest.current = next;
        saveSoon(next);
        return next;
      });
      setErrors((current) => {
        const next = { ...current };
        for (const path of [...pathsOf("jobTypeId"), ...pathsOf("durationMinutes")])
          delete next[path];
        return next;
      });
    },
    [saveSoon],
  );

  /** A time from the picker: its wall clock is the business's, stored as UTC. */
  const pickTime = useCallback(
    (picked: Date) => {
      if (!timeZone.data) return;
      update("scheduledAt", scheduledAtFromPick(picked, timeZone.data));
      update("when", "scheduled");
    },
    [timeZone.data, update],
  );

  const jobTypes = useJobTypes(businessId);
  const jobType: JobType | undefined = jobTypes.data?.find((type) => type.id === draft?.jobTypeId);
  const phone = draft ? lookupPhone(draft.phone) : null;
  const lookup = useCustomerLookup(businessId, phone, canSeeCustomers);
  const customer = lookup.data ?? null;

  // A known customer fills empty name and address, once per phone (F1).
  useEffect(() => {
    if (!customer || !phone || customer.phone !== phone || filledFor.current === phone) return;
    filledFor.current = phone;
    setDraft((current) => {
      if (!current) return current;
      const next = fillFromCustomer(current, customer);
      latest.current = next;
      saveSoon(next);
      return next;
    });
  }, [customer, phone, saveSoon]);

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
        businessId,
        selfId: userId,
        canAssign,
        ...(lastBusiness ? { lastBusiness } : {}),
        // The job exists: stop saving and remove the draft after any write already queued. A
        // failed clear is only shown; it must not hide that the job was created.
        onJobCreated: async () => {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          latest.current = null;
          if (!(await saver.finish())) setSaveFailed(true);
        },
      }),
    [businessId, userId, canAssign, saver, lastBusiness],
  );

  /** The held day's calendar, for the overlap dialog's busy job; none: the short form. */
  const busyCalendar = useCallback(async (): Promise<Calendar | undefined> => {
    const at = draft?.scheduledAt;
    if (!at || !timeZone.data) return undefined;
    const from = businessClock(new Date(at), timeZone.data).day;
    const result = await api.call(getCalendar, { query: { businessId, from, days: 1 } });
    return result.ok ? result.value : undefined;
  }, [businessId, draft?.scheduledAt, timeZone.data]);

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
          setOffers({ kind: "no_techs" });
          return;
        // On Pick techs the ticks stay and Send again sends only the offers.
        case "offers_offline":
          if (pickOpen.current) pickMessage(t("newJob.offline.short"));
          else setOffers({ kind: "offline" });
          return;
        case "offers_invalid":
          pickMessage(outcome.message);
          return;
        case "offers_failed":
          if (pickOpen.current) pickMessage(errorMessage(outcome.error));
          else setOffers({ kind: "failed", error: outcome.error });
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
          setErrors(outcome.fieldErrors);
          setBanner(t("newJob.check"));
          return;
        case "offline":
          setBanner(t("newJob.offline"));
          return;
        case "failed":
          setBanner(errorMessage(outcome.error));
          return;
      }
    },
    [busyCalendar, onCreated, pickMessage, businessId],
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

  /** A Who gets it row. */
  const choose = useCallback(
    (who: Who) => {
      setDraft((current) => {
        if (!current) return current;
        const next = withWho(current, who);
        latest.current = next;
        saveSoon(next);
        return next;
      });
    },
    [saveSoon],
  );

  /** The X on Assign directly. */
  const removeTech = useCallback(() => {
    setDraft((current) => {
      if (!current) return current;
      const next = clearTech(current);
      latest.current = next;
      saveSoon(next);
      return next;
    });
  }, [saveSoon]);

  const submit = useCallback(
    (allowOpenJob = false) => {
      const current = latest.current;
      if (!current || saver.done || send.isPending) return;
      const problems = formProblems(current, jobType);
      if (Object.keys(problems).length > 0) {
        setErrors(
          Object.fromEntries(
            Object.entries(problems).map(([path, problem]) => [
              path,
              t(`newJob.problem.${problem}`),
            ]),
          ),
        );
        setBanner(t("newJob.check"));
        return;
      }
      // Never true here: formProblems marks a missing job type. Kept for the type.
      if (!jobType) return;
      setBanner(null);
      send.mutate(() => flow.send(current, { jobType, allowOpenJob }));
    },
    [flow, jobType, saver, send.isPending, send.mutate],
  );

  return {
    draft,
    update,
    setCustomField,
    errors,
    banner,
    openJob,
    sending: send.isPending,
    saveFailed,
    timeZone,
    pickNow,
    pickTime,
    pickAddress,
    pickJobType,
    jobTypes,
    jobType,
    customer: customer && customer.phone === phone ? customer : null,
    submit,
    assign,
    assignAnyway,
    retryAssign,
    pickAnotherTech,
    removeTech,
    canAssign,
    choose,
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
