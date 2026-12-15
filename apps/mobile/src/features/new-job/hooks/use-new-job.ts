// The New job form: the draft (saved on the device as it is typed), customer lookup, job types
// and Create job. Rules live in ../form.ts and ../send.ts; this only wires them to React.
import { createJob, type JobType } from "@jovi/shared";
import { useMutation } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage, t } from "../../../i18n";
import { api, deviceStorage } from "../../auth";
import { createDraftSaver } from "../draft-saver";
import { createDraftStore } from "../draft-store";
import {
  emptyDraft,
  type FieldErrors,
  fillFromCustomer,
  formProblems,
  lookupPhone,
  type NewJobDraft,
  toCreateBody,
} from "../form";
import { outcomeOf, type SendOutcome } from "../send";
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
  /** Called after the job was created and the draft cleared. */
  onCreated: () => void;
}

export function useNewJob({ businessId, userId, canSeeCustomers, onCreated }: NewJobOptions) {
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

  // The saved draft comes back; none: a new one with its own job id.
  useEffect(() => {
    let live = true;
    // Storage that can't be read starts an empty draft: the form must still open.
    const saved = store.load().catch(() => null);
    void saved.then((found) => {
      if (!live) return;
      const start = found ?? emptyDraft(randomUUID());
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

  const send = useMutation({
    mutationFn: async (allowOpenJob: boolean): Promise<SendOutcome> => {
      const current = latest.current;
      if (!current || !jobType) return { kind: "invalid", fieldErrors: {} };
      const body = toCreateBody(current, { businessId, jobType, allowOpenJob });
      const outcome = outcomeOf(await api.call(createJob, { body }));
      if (outcome.kind === "created") {
        // The job exists: stop saving and remove the draft after any write already queued. A
        // failed clear is only shown; it must not hide that the job was created.
        if (saveTimer.current) clearTimeout(saveTimer.current);
        latest.current = null;
        if (!(await saver.finish())) setSaveFailed(true);
      }
      return outcome;
    },
    onSuccess: (outcome) => {
      switch (outcome.kind) {
        case "created":
          onCreated();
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
    // A throw outside the API call (storage, token): the draft stays, the owner can try again.
    onError: () => setBanner(t("errors.general")),
  });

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
      setBanner(null);
      send.mutate(allowOpenJob);
    },
    [jobType, saver, send.isPending, send.mutate],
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
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
