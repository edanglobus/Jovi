// Close the job in the side panel (B321): what is typed for the open job, its split, and what an
// answer does to the panel. Then every ["jobs"] query reads again. The send is in use-close-send.ts,
// words and rules in ../close.ts and @jovi/shared `close-job`.
import {
  addPart,
  changeCount,
  type JobDetail,
  type JobListItem,
  type JobStatus,
  type MoneyParty,
  type PaymentMethod,
  pickPaidTo,
  removePart,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { myBusinessesQuery } from "../../ui";
import {
  amountInvalid,
  type CloseDraft,
  type CloseFailure,
  closeFailure,
  closeOf,
  EMPTY_PART,
  type FailedStep,
  howOf,
  isQuote,
  lateCloseFailure,
  mayHaveClosed,
  nextStep,
  partPriceCents,
  partWaitsFailure,
  photoFailure,
  pickHow,
  pickOther,
  startClose,
  type TypedPart,
} from "../close";
import { jobTitle, techFirstName } from "../jobs";
import type { LateFailure } from "./use-choose-tech";
import { useClosePreview } from "./use-close-preview";
import { type CloseSend, useCloseSend } from "./use-close-send";
import { useFinishedPhoto } from "./use-finished-photo";
import { type JobDetailView, jobDetailKey } from "./use-job-detail";
import { useLateFailures } from "./use-late-failures";

/** On top of the job, once its form is gone: it closed, or an older try failed. */
export type CloseNotice = { done: boolean; title: string; body: string };

type Failed = CloseFailure & { confirmed: boolean };

type Change = (next: (now: CloseDraft) => CloseDraft) => void;

/** What each field, and each part, does to what is typed. */
const fieldsOf = (change: Change) => ({
  onAmount: (amount: string) => change((now) => ({ ...now, amount })),
  onHow: (how: Parameters<typeof pickHow>[1]) => change((now) => pickHow(now, how)),
  onOther: (method: PaymentMethod) => change((now) => pickOther(now, method)),
  onPaidTo: (paidTo: MoneyParty) => change((now) => pickPaidTo(now, paidTo)),
  onPartsOpen: () => change((now) => ({ ...now, partsOpen: !now.partsOpen })),
  onPart: (part: Partial<TypedPart> | null) =>
    change((now) => ({
      ...now,
      // What was missing shows again on the next Add.
      part: part && { ...EMPTY_PART, ...now.part, ...part, tried: false },
    })),
  onAddPart: () =>
    change((now) => {
      if (now.part === null) return now;
      const { name, paidBy } = now.part;
      const eachCents = partPriceCents(now.part) ?? 0;
      const parts = addPart(now.parts, { name: name.trim(), eachCents, count: 1, paidBy });
      return parts === now.parts
        ? { ...now, part: { ...now.part, tried: true } }
        : { ...now, parts, part: null };
    }),
  onCount: (index: number, by: number) =>
    change((now) => ({ ...now, parts: changeCount(now.parts, index, by) })),
  onRemovePart: (index: number) =>
    change((now) => ({ ...now, parts: removePart(now.parts, index) })),
});

/** The job as last read; no status until it is. */
const jobNow = (detail: JobDetailView) =>
  detail.state === "ready"
    ? { status: detail.job.status, quote: detail.job.quotedPriceCents }
    : { status: null, quote: null };

const hasLeft = (status: JobStatus | null) => status !== null && status !== "arrived";

/** Who is who in the form's words, also while a name is not known. */
const namesOf = (job: JobListItem | null, business: { name: string } | undefined) => ({
  techName: (job && techFirstName(job)) ?? t("jobs.money.theTech"),
  businessName: business?.name ?? t("jobs.close.theBusiness"),
});

export function useCloseJob(
  businessId: string | null,
  job: JobListItem | null,
  detail: JobDetailView,
  actions: readonly string[],
) {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CloseDraft | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [asking, setAsking] = useState(false);
  const [gone, setGone] = useState(false);
  // A try with no answer may have closed it: a later "it changed" must not say nothing was saved.
  const [maybeClosed, setMaybeClosed] = useState(false);
  const [notice, setNotice] = useState<CloseNotice | null>(null);
  const photo = useFinishedPhoto();
  const late = useLateFailures<CloseSend & { failed: FailedStep }>(businessId, jobId);

  const clear = () => {
    setOpen(false);
    setDraft(null);
    setFailed(null);
    setAsking(false);
    setGone(false);
    setMaybeClosed(false);
    photo.clear();
  };
  // Another job, business or none starts clean, set during render so B never shows A's amount.
  const place = `${businessId} ${jobId}`;
  const [shownPlace, setShownPlace] = useState(place);
  if (shownPlace !== place) {
    setShownPlace(place);
    clear();
    setNotice(null);
  }

  // An answer can come after the panel closed, or opened again: it acts only on its own visit.
  const visit = useRef(0);
  const openPlace = useRef(place);
  useEffect(() => {
    openPlace.current = place;
    visit.current += 1;
  }, [place]);

  const sender = useCloseSend({
    onPhotoSent: photo.markSent,
    onClosed: landed,
    onFailed: (send, step) =>
      send.visit === visit.current ? failedHere(step, send.confirmed) : failedLate(send, step),
  });
  const { status, quote } = jobNow(detail);
  const sending = jobId !== null && sender.waiting.includes(jobId);
  const changed = gone || (!sending && hasLeft(status));
  const isOpen = open && draft !== null && status !== null;
  const close = businessId !== null && isOpen ? closeOf(businessId, draft) : null;
  const preview = useClosePreview(jobId, close);
  const names = useQuery({ ...myBusinessesQuery, enabled: isOpen });

  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });

  function landed(send: CloseSend) {
    const key = jobDetailKey(send.businessId, send.jobId);
    // At once, so the job never offers a second close while it is read again.
    client.setQueryData<JobDetail>(key, (now) => now && { ...now, status: "done" });
    if (openPlace.current === `${send.businessId} ${send.jobId}`) {
      clear();
      setNotice({ done: true, title: t("jobs.close.closed"), body: "" });
    }
    readAgain();
  }

  function failedHere({ step, code }: FailedStep, confirmed: boolean) {
    if (code === "illegal_status_change" || code === "not_found") {
      setGone(true);
      readAgain();
      return;
    }
    if (code === "parts_above_amount_not_confirmed") {
      setAsking(true);
      return;
    }
    if (step === "photo") {
      setFailed({ ...photoFailure(code), confirmed });
      return;
    }
    if (mayHaveClosed(code)) setMaybeClosed(true);
    setFailed({ ...closeFailure(code), confirmed });
  }

  function failedLate(send: CloseSend, step: FailedStep) {
    readAgain();
    if (openPlace.current !== `${send.businessId} ${send.jobId}`) {
      late.add({ code: step.code, send: { ...send, failed: step } });
      return;
    }
    // The panel was closed and opened again on this job: its form is a new one.
    const { title, reason } = lateCloseFailure(send.jobTitle, step);
    setNotice({ done: false, title, body: reason });
  }

  const canSend = close !== null && !photo.preparing && !sending && !changed;
  const send = (confirmed: boolean) => {
    if (!canSend || close === null || job === null || draft === null) return;
    const step = nextStep(draft, close, confirmed);
    setAsking(step === "confirm");
    setFailed(step === "part_waits" ? { ...partWaitsFailure(), confirmed } : null);
    if (step === "part_waits") setDraft({ ...draft, partsOpen: true });
    if (step !== "send") return;
    sender.fire({
      businessId: close.businessId,
      jobId: job.id,
      jobTitle: jobTitle(job),
      close,
      confirmed,
      photo: photo.photo,
      visit: visit.current,
    });
  };

  /** Each change drops the last failure: the next send is another one. */
  const change: Change = (next) => {
    setDraft((now) => now && next(now));
    setFailed(null);
  };
  const business = names.data?.businesses.find((one) => one.id === businessId);
  return {
    /** Close the job may show in the footer (display only; the API checks every call). */
    canClose: actions.includes("job.close"),
    open: isOpen,
    draft,
    invalid: draft !== null && amountInvalid(draft),
    sameAsQuote: draft !== null && isQuote(draft, quote),
    how: draft && howOf(draft),
    ...namesOf(job, business),
    preview,
    photo,
    sending,
    canSend,
    /** The job moved on: why, in place of the send. */
    changed: changed ? t(maybeClosed ? "jobs.close.maybeSaved" : "jobs.close.changed") : null,
    failed,
    asking,
    notice,
    late: late.late.map(
      ({ send: one }): LateFailure => ({
        jobId: one.jobId,
        ...lateCloseFailure(one.jobTitle, one.failed),
        onClose: () => late.drop(one.jobId),
      }),
    ),
    onOpen: () => {
      if (status === null) return;
      setDraft((now) => now ?? startClose(quote));
      setNotice(null);
      setOpen(true);
    },
    /** Back or Cancel: what was typed stays for this job. */
    onBack: () => {
      if (sending) return;
      setOpen(false);
      setGone(false);
      setAsking(false);
    },
    ...fieldsOf(change),
    onPhoto: (file: File) => {
      setFailed(null);
      photo.onPick(file);
    },
    onRemovePhoto: () => {
      setFailed(null);
      photo.clear();
    },
    onSend: () => send(false),
    /** The same body and key again. */
    onRetry: () => send(failed?.confirmed ?? false),
    onCloseAnyway: () => send(true),
    onKeepForm: () => setAsking(false),
  };
}

export type CloseJobView = ReturnType<typeof useCloseJob>;
