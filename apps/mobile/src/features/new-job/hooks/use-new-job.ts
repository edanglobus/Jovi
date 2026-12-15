// The New job form: the draft (saved on the device as it is typed), customer lookup, job types
// and Create job. Rules live in ../form.ts and ../send.ts; this only wires them to React.
import { businessClock, type Calendar, getCalendar, type JobType } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage, t } from "../../../i18n";
import { api, deviceStorage } from "../../auth";
import {
  type AssignOutcome,
  type CallApi,
  clearTech,
  createAssignFlow,
  draftOnOpen,
  type SlotParams,
} from "../assign";
import { createDraftSaver } from "../draft-saver";
import { createDraftStore } from "../draft-store";
import {
  emptyDraft,
  type FieldErrors,
  fillFromCustomer,
  formProblems,
  lookupPhone,
  type NewJobDraft,
} from "../form";
import { chooseNow, scheduledAtFromPick } from "../when";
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
  /** Opened from a calendar slot (B137): its time and tech replace the draft's, once. */
  slot?: SlotParams | undefined;
  /** Called after the job was created (and given to the tech, if any) and the draft cleared. */
  onCreated: () => void;
}

/** api.call for the two routes the flow sends. */
const callApi: CallApi = (route, input) => api.call(route, input as never);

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
  slot,
  onCreated,
}: NewJobOptions) {
  // The screen keys this hook's component by person and business, so these never change in place.
  const store = useMemo(
    () => createDraftStore(deviceStorage, userId, businessId),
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
  // The slot is read once, when the form opens.
  const openedFrom = useRef({ slot, canAssign });

  // The saved draft comes back; none: a new one with its own job id.
  useEffect(() => {
    let live = true;
    // Storage that can't be read starts an empty draft: the form must still open.
    const saved = store.load().catch(() => null);
    void saved.then((found) => {
      if (!live) return;
      const base = found ?? emptyDraft(randomUUID());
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
  // Kept for the form's life: after Create job it holds the job and tech, so "anyway" and Try
  // again send only the assign.
  const flow = useMemo(
    () =>
      createAssignFlow({
        call: callApi,
        businessId,
        // The job exists: stop saving and remove the draft after any write already queued. A
        // failed clear is only shown; it must not hide that the job was created.
        onJobCreated: async () => {
          if (saveTimer.current) clearTimeout(saveTimer.current);
          latest.current = null;
          if (!(await saver.finish())) setSaveFailed(true);
        },
      }),
    [businessId, saver],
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
    async (outcome: AssignOutcome) => {
      switch (outcome.kind) {
        case "created":
        case "closed":
          setAssign(null);
          onCreated();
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
    [busyCalendar, onCreated],
  );

  const send = useMutation({
    mutationFn: async (step: () => Promise<AssignOutcome>) => land(await step()),
    // A throw outside the API call (storage, token): the draft stays, the owner can try again.
    onError: () => setBanner(t("errors.general")),
  });

  /** "Assign to Mike anyway": the same job, allowOverlap true. */
  const assignAnyway = useCallback(() => send.mutate(() => flow.assignAnyway()), [flow, send]);
  /** Try again after an offline assign: only the assign. */
  const retryAssign = useCallback(() => send.mutate(() => flow.tryAgain()), [flow, send]);
  /** "Pick another tech": New job closes, the job stays Unassigned (needs-edan #198). */
  const pickAnotherTech = useCallback(() => void land(flow.pickAnotherTech()), [flow, land]);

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
      send.mutate(() => flow.create(current, { jobType, allowOpenJob }));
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
    jobTypes,
    jobType,
    customer: customer && customer.phone === phone ? customer : null,
    submit,
    assign,
    assignAnyway,
    retryAssign,
    pickAnotherTech,
    removeTech,
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
