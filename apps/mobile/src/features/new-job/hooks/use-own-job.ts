// Add a job (B436): the draft, who the job is for, sending it once and Undo after it. Rules live in
// ../own-job.ts and ../own-job-send.ts; this only wires them to React.
import { haptic } from "@jovi/ui";
import { getRandomBytes } from "expo-crypto";
import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { errorMessage, t } from "../../../i18n";
import { api, deviceStorage, refreshSession, useSignedIn } from "../../auth";
import { leaveSavedReads, useWorkBusinesses } from "../../my-schedule";
import { createDraftStore, OWN_DRAFT } from "../draft-store";
import { fillFromPick, type NewJobDraft, startDraft, withStreet } from "../form";
import {
  afterRefusal,
  afterUndo,
  jobsCanBeFor,
  renewed,
  sendLabel,
  settledPick,
  type WorkFor,
  withBusiness,
} from "../own-job";
import { type OwnJobCall, type OwnJobOutcome, sendOwnJob } from "../own-job-send";
import { sentToast } from "../sent-toast";
import { type LaterWhen, withPick } from "../when";
import { isSignedIn } from "./app-drafts";
import { useAddressSuggestions } from "./use-address-suggestions";
import { useDraft } from "./use-draft";
import { useFormFields } from "./use-form-fields";
import { useJobTypes } from "./use-job-types";

const callApi: OwnJobCall = (route, input) => api.call(route, input as never);

/** After Undo: the job leaves the phone's saved copy, and what was typed comes back, unless a new one was started. */
async function cleanAfterUndo(userId: string, businessId: string, typed: NewJobDraft) {
  if (!isSignedIn(userId)) return false;
  await leaveSavedReads(userId, businessId, typed.id).catch(() => undefined);
  const store = createDraftStore(deviceStorage, userId, OWN_DRAFT, Date.now, () =>
    isSignedIn(userId),
  );
  try {
    if ((await store.load()) !== null) return false;
    await store.save(afterUndo(typed, getRandomBytes));
    return true;
  } catch {
    // The phone can't write it: the bar then doesn't say it is kept.
    return false;
  }
}

export function useOwnJob({ userId, onAdded }: { userId: string; onAdded: () => void }) {
  const { draft, latest, change, flush, finish, isFinished, saveFailed } = useDraft({
    userId,
    businessId: OWN_DRAFT,
    open: (saved) => startDraft(saved, getRandomBytes),
  });
  const work = useWorkBusinesses();
  const list = jobsCanBeFor(useSignedIn()?.businesses ?? {}, work.businesses);
  const business = list?.find((one) => one.id === draft?.businessId) ?? null;
  const nameOf = (id: string) =>
    list?.find((one) => one.id === id)?.name ?? t("addJob.theBusiness");

  const jobTypes = useJobTypes(business?.id ?? null);
  /** React draws `sending` too late for a second finger. */
  const isBusy = useRef(false);
  const changeRenewed = useCallback(
    (next: (current: NewJobDraft) => NewJobDraft) =>
      change((current) => renewed(current, next(current), getRandomBytes)),
    [change],
  );
  /** Locked while it is sent: a change then would not be in the job on its way, and its draft then goes. */
  const changeTyped = useCallback(
    (next: (current: NewJobDraft) => NewJobDraft) => (isBusy.current ? null : changeRenewed(next)),
    [changeRenewed],
  );
  const fields = useFormFields({ draft, change: changeTyped, jobTypes, isOwn: true });
  const { edit, refuse, setBanner, setErrors } = fields;
  const [openJob, setOpenJob] = useState(false);
  /** The job of this draft is saved and can't be sent again: this says why, and only Done is left. */
  const [ended, setEnded] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const isLoaded = draft !== null;
  // A new list is a new array at every draw, so its ids say when it changed.
  const listed = list?.map((one) => one.id).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `listed` stands for `list`; `sending`: a list that changed meanwhile waited.
  useEffect(() => {
    if (isLoaded && list) edit((current) => settledPick(current, list));
  }, [isLoaded, listed, sending, edit]);

  const pickBusiness = (next: WorkFor) => {
    edit((current) => withBusiness(current, next));
    // They were about the other business.
    setOpenJob(false);
    setErrors({});
    setBanner(null);
  };
  const typePhone = (phone: string) => {
    edit((current) => ({ ...current, phone }), ["phone"]);
    setOpenJob(false);
  };
  const pickTime = (when: LaterWhen, picked: Date) => {
    if (!business) return;
    const { timeZone } = business;
    const pick = { when, picked, timeZone, now: new Date() };
    edit((current) => ({ ...withPick(current, pick), pickedZone: timeZone }), ["scheduledAt"]);
  };
  const pickAddress = useCallback(
    (pick: { street: string; placeId: string | null }) =>
      edit((current) => fillFromPick(current, pick), ["address"]),
    [edit],
  );
  const addresses = useAddressSuggestions({
    businessId: business?.id ?? null,
    // Never the customer's: the tech must not learn that the business knows them.
    lastAddress: null,
    properties: [],
    onPick: pickAddress,
  });
  const typeStreet = (text: string) => {
    edit((current) => withStreet(current, text), ["address"]);
    addresses.type(text);
  };

  const end = async (words: string) => {
    await finish();
    setEnded(words);
  };
  const land = async (outcome: OwnJobOutcome, sent: NewJobDraft, to: WorkFor) => {
    switch (outcome.kind) {
      case "created":
        await finish();
        // They signed out meanwhile: the bar is not for the next person.
        if (!isSignedIn(userId)) return;
        sentToast.showAdded({
          jobId: sent.id,
          businessId: to.id,
          name: to.name,
          onUndone: () => cleanAfterUndo(userId, to.id, sent),
        });
        haptic("success");
        // Closed by hand meanwhile: going back would leave the screen under it.
        if (isOpen.current) onAdded();
        return;
      case "open_job":
        setOpenJob(true);
        return;
      case "invalid":
        refuse(outcome.fieldErrors);
        return;
      case "id_taken":
        return end(t("addJob.idTaken", { name: to.name }));
      case "already_saved":
        return end(t("addJob.alreadySaved", { name: nameOf(outcome.businessId) }));
      case "not_allowed":
        setBanner(t("addJob.notAllowed", { name: to.name }));
        setOpenJob(false);
        // It may be saved by an earlier try, so the next one is a new job.
        changeRenewed(afterRefusal);
        // Not signed in any more, or no network: the list then stays as it is.
        await refreshSession().catch(() => undefined);
        work.refetch();
        return;
      case "offline":
        setBanner(t("newJob.offline"));
        return;
      case "failed":
        setBanner(errorMessage(outcome.error));
        return;
      case "signed_out":
        return;
    }
  };

  const remember = async (sent: NewJobDraft["sent"]) => {
    change((current) => ({ ...current, sent }));
    await flush();
  };
  const submit = async () => {
    const current = latest.current;
    if (!current || !business || isBusy.current) return;
    const jobType = fields.check(current);
    if (!jobType) return;
    isBusy.current = true;
    Keyboard.dismiss();
    setSending(true);
    setBanner(null);
    try {
      const job = { businessId: business.id, jobType, allowOpenJob: openJob };
      const outcome = await sendOwnJob(
        { call: callApi, remember, isStillSignedIn: () => isSignedIn(userId) },
        current,
        job,
      );
      await land(outcome, current, business);
    } catch {
      // Outside the API call (storage, token): the draft stays, they can try again.
      setBanner(t("errors.general"));
    } finally {
      isBusy.current = false;
      setSending(false);
    }
  };

  return {
    ...fields,
    draft,
    isFinished,
    saveFailed,
    openJob,
    ended,
    sending,
    businesses: { list, state: work.state, readAgain: work.refetch },
    business,
    pickBusiness,
    /** Nobody is looked up here. */
    customer: null,
    typePhone,
    typeStreet,
    addresses,
    jobTypes,
    zone: {
      timeZone: business?.timeZone,
      needsBusiness: true,
      failed: false,
      readAgain: () => undefined,
    },
    pickTime,
    sendLabel: sendLabel(business, openJob),
    submit: () => void submit(),
  };
}

export type OwnJobForm = ReturnType<typeof useOwnJob>;
