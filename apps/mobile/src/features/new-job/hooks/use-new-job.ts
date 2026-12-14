// The New job form: the draft (saved on the device as it is typed), customer lookup, job types
// and Create job. Rules live in ../form.ts and ../send.ts; this only wires them to React.
import { createJob, type JobType } from "@jovi/shared";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage, t } from "../../../i18n";
import { api, deviceStorage } from "../../auth";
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
import { outcomeOf } from "../send";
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
  const store = useMemo(() => createDraftStore(deviceStorage, userId), [userId]);
  const [draft, setDraft] = useState<NewJobDraft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [openJob, setOpenJob] = useState(false);
  const [sending, setSending] = useState(false);
  const latest = useRef<NewJobDraft | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filledFor = useRef<string | null>(null);

  // The saved draft comes back; none: a new one with its own job id.
  useEffect(() => {
    let live = true;
    void store.load().then((saved) => {
      if (!live) return;
      const start = saved ?? emptyDraft(randomUUID());
      latest.current = start;
      setDraft(start);
    });
    return () => {
      live = false;
    };
  }, [store]);

  const saveSoon = useCallback(
    (next: NewJobDraft) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void store.save(next), SAVE_DELAY_MS);
    },
    [store],
  );

  // Leaving the sheet saves at once, so a draft typed just before closing is kept.
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (latest.current) void store.save(latest.current);
    },
    [store],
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

  const submit = useCallback(
    async (allowOpenJob = false) => {
      const current = latest.current;
      if (!current || sending) return;
      const problems = formProblems(current, jobType);
      if (Object.keys(problems).length > 0 || !jobType) {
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
      setSending(true);
      setBanner(null);
      const body = toCreateBody(current, { businessId, jobType, allowOpenJob });
      const outcome = outcomeOf(await api.call(createJob, { body }));
      setSending(false);
      switch (outcome.kind) {
        case "created":
          if (saveTimer.current) clearTimeout(saveTimer.current);
          latest.current = null;
          await store.clear();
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
    [businessId, jobType, onCreated, sending, store],
  );

  return {
    draft,
    update,
    setCustomField,
    errors,
    banner,
    openJob,
    sending,
    jobTypes,
    jobType,
    customer: customer && customer.phone === phone ? customer : null,
    submit,
  };
}

export type NewJobForm = ReturnType<typeof useNewJob>;
