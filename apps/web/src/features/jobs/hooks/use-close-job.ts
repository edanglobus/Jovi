// Close the job in the side panel (B321): what is typed for the open job, its split, and what an
// answer does to the panel. Then the jobs and the money they changed read again (../read-again.ts). The send is in use-close-send.ts,
// words and rules in ../close.ts and @jovi/shared `close-job`.
import {
  type DoneClose,
  isGoneCode,
  type JobDetail,
  type JobListItem,
  type JobStatus,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { myBusinessesQuery } from "../../ui";
import {
  amountInvalid,
  type CloseDraft,
  type CloseFailure,
  type CloseRights,
  closeFailure,
  closeOf,
  closeShown,
  type FailedStep,
  forAnotherTech,
  howOf,
  isQuote,
  mayHaveSaved,
  nextStep,
  partWaitsFailure,
  photoFailure,
  START_CLOSE,
  withQuote,
} from "../close";
import { type Change, fieldsOf } from "../close-fields";
import { jobTitle, techFirstName } from "../jobs";
import { readMoneyAgain } from "../read-again";
import { useClosePreview } from "./use-close-preview";
import { type CloseSend, useCloseSend } from "./use-close-send";
import { useFinishedPhoto } from "./use-finished-photo";
import { useHiddenClose } from "./use-hidden-close";
import { type JobDetailView, jobDetailKey } from "./use-job-detail";
import { type LateFailure, useLateFailures } from "./use-late-failures";
import { placeOf, useLostCloses } from "./use-lost-closes";

/** On top of the job, once its form is gone: it closed, or an older try failed. */
export type CloseNotice = { done: boolean; title: string; body: string };

/** `confirmed`: the close they said yes to, when they did. */
type Failed = CloseFailure & { confirmed: DoneClose | null };

/** The yes was to these parts above this amount: the quote may have changed it meanwhile. */
const saidYesTo = (confirmed: DoneClose | null, close: DoneClose | null) =>
  confirmed !== null &&
  confirmed.amountCents === close?.amountCents &&
  confirmed.parts === close.parts;

/** What came of a send, on this job: its words follow what is known by then. */
type Landed = { done: true } | { done: false; jobTitle: string; failed: FailedStep };

/** Whose job it was when the form opened: the split, the money and the parts are theirs. */
type FormTech = Pick<JobDetail, "techId" | "techName">;

/** The job as last read; no status until it is. */
const jobNow = (detail: JobDetailView) =>
  detail.state === "ready"
    ? { status: detail.job.status, quote: detail.job.quotedPriceCents }
    : { status: null, quote: null };

const isAnotherTech = (detail: JobDetailView, tech: FormTech | null) =>
  detail.state === "ready" && tech !== null && detail.job.techId !== tech.techId;

/** Who has the job now, when it is another tech's and can still be closed: then no try closed it. */
const newTechWords = (detail: JobDetailView, tech: FormTech | null, rights: CloseRights) => {
  if (detail.state !== "ready" || !isAnotherTech(detail, tech)) return null;
  if (detail.job.techId === null || !closeShown(detail.job.status, rights)) return null;
  // An erased person has no name, and "Removed person has this job now" says nothing.
  const name = detail.job.techName?.trim() ? techFirstName(detail.job) : null;
  return name === null ? t("jobs.close.anotherTechHasIt") : t("jobs.close.techHasIt", { name });
};

/** A job another tech can close was not closed by an older try, so nothing was saved for sure. */
const changedWords = (newTech: string | null, unsure: string) =>
  newTech === null ? unsure : t("jobs.close.changed");

/** No longer theirs to read, also while it is asked again. */
const isRefused = (detail: JobDetailView) => detail.state !== "ready" && detail.refused;

/** Who the form names: no one once the job is refused. */
const techToName = (detail: JobDetailView, tech: FormTech | null) =>
  isRefused(detail) ? null : tech;

/** Can't be closed any more, or no longer theirs to read: the form opened from a job that was read. */
const isGone = (detail: JobDetailView, status: JobStatus | null, rights: CloseRights) =>
  detail.state === "error" || isRefused(detail) || (status !== null && !closeShown(status, rights));

/** The quote as last read. `onNew` runs during render when it is another one. */
function useQuote(detail: JobDetailView, onNew: () => void) {
  const { status, quote } = jobNow(detail);
  const [kept, setKept] = useState(quote);
  if (status !== null && quote !== kept) {
    setKept(quote);
    onNew();
  }
  return { status, quote: isRefused(detail) ? null : kept };
}

const looksOf = (draft: CloseDraft | null, quote: number | null) => ({
  invalid: draft !== null && amountInvalid(draft),
  sameAsQuote: draft !== null && isQuote(draft, quote),
  how: draft && howOf(draft),
});

function noticeOf(
  landed: Landed,
  words: (title: string, step: FailedStep) => { title: string; reason: string },
): CloseNotice {
  if (landed.done) return { done: true, title: t("jobs.close.closed"), body: "" };
  const { title, reason } = words(landed.jobTitle, landed.failed);
  return { done: false, title, body: reason };
}

/** Who is who in the form's words, also while a name is not known. */
const namesOf = (tech: FormTech | null, business: { name: string } | undefined) => ({
  techName: (tech && techFirstName(tech)) ?? t("jobs.money.theTech"),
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
  const rights: CloseRights = {
    canClose: actions.includes("job.close"),
    canSeeAll: actions.includes("job.view_all"),
  };
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<CloseDraft | null>(null);
  const [formTech, setFormTech] = useState<FormTech | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [asking, setAsking] = useState(false);
  const [gone, setGone] = useState(false);
  const lost = useLostCloses();
  const [landedHere, setLandedHere] = useState<Landed | null>(null);
  const photo = useFinishedPhoto();
  const late = useLateFailures<CloseSend & { failed: FailedStep }>(businessId, jobId);

  const clear = () => {
    setOpen(false);
    setTyped(null);
    setFormTech(null);
    setFailed(null);
    setAsking(false);
    setGone(false);
    photo.clear();
  };
  // Another job, business or none starts clean, set during render so B never shows A's amount.
  const here = { businessId, jobId };
  const place = placeOf(here);
  const [shownPlace, setShownPlace] = useState(place);
  if (shownPlace !== place) {
    setShownPlace(place);
    clear();
    setLandedHere(null);
  }

  const hidden = useHiddenClose(here, detail);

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
      send.visit === visit.current ? failedHere(send, step) : failedLate(send, step),
  });
  const { status, quote } = useQuote(detail, () => {
    if (typed?.amountTyped !== false) return;
    // Another amount is another send: the last failure and its question were about the old one.
    setFailed(null);
    setAsking(false);
  });
  const draft = typed && withQuote(typed, quote);
  const sending = jobId !== null && sender.waiting.includes(jobId);
  const isOpen = open && draft !== null;
  const close = businessId !== null && isOpen ? closeOf(businessId, draft, formTech) : null;
  const anotherTech = isAnotherTech(detail, formTech);
  // The API would answer with the new tech's split, under the old tech's name.
  const splitShows = !anotherTech && !isRefused(detail);
  const preview = useClosePreview(jobId, splitShows ? close : null);
  const names = useQuery({ ...myBusinessesQuery, enabled: isOpen });

  // The split was refused because the job moved on: see how it is now.
  const splitRefused = preview.view.kind === "changed";
  useEffect(() => {
    if (splitRefused) void client.invalidateQueries({ queryKey: ["jobs"] });
  }, [splitRefused, client]);
  const movedOn = splitRefused || anotherTech || isGone(detail, status, rights);
  const changed = gone || (!sending && movedOn);
  const newTech = newTechWords(detail, formTech, rights);
  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });

  function landed(send: CloseSend) {
    const key = jobDetailKey(send.businessId, send.jobId);
    // At once, so the job never offers a second close while it is read again.
    client.setQueryData<JobDetail>(key, (now) => now && { ...now, status: "done" });
    lost.forget(send);
    hidden.noteWorked(send);
    if (openPlace.current === placeOf(send)) {
      clear();
      setLandedHere({ done: true });
    }
    readMoneyAgain(client, send.businessId);
  }

  function failedHere(send: CloseSend, failure: FailedStep) {
    const { step, code } = failure;
    const confirmed = send.confirmed ? send.close : null;
    if (code === "illegal_status_change" || code === "not_found") {
      setGone(true);
      readAgain();
      return;
    }
    if (isGoneCode(code)) readAgain();
    if (code === "parts_above_amount_not_confirmed") {
      setAsking(true);
      return;
    }
    if (step === "photo") {
      setFailed({ ...photoFailure(code), confirmed });
      return;
    }
    lost.note(send, failure);
    if (mayHaveSaved(code)) readMoneyAgain(client, send.businessId);
    setFailed({ ...closeFailure(code), confirmed });
  }

  function failedLate(send: CloseSend, step: FailedStep) {
    lost.note(send, step);
    readMoneyAgain(client, send.businessId);
    if (openPlace.current !== placeOf(send)) {
      late.add({ code: step.code, send: { ...send, failed: step } });
      return;
    }
    // The panel was closed and opened again on this job: its form is a new one.
    setLandedHere({ done: false, jobTitle: send.jobTitle, failed: step });
  }

  const canSend = close !== null && !photo.preparing && !sending && !changed;
  const send = (confirmed: boolean) => {
    if (!canSend || close === null || job === null || draft === null) return;
    const step = nextStep(draft, close, confirmed);
    setAsking(step === "confirm");
    setFailed(step === "part_waits" ? { ...partWaitsFailure(), confirmed: null } : null);
    if (step === "part_waits") setTyped({ ...draft, partsOpen: true });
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
    setTyped((now) => now && next(now));
    setFailed(null);
  };
  const business = names.data?.businesses.find((one) => one.id === businessId);
  return {
    /** For the footer: when Close the job shows. */
    rights,
    open: isOpen,
    draft,
    ...looksOf(draft, quote),
    ...namesOf(techToName(detail, formTech), business),
    preview,
    splitShows,
    photo,
    sending,
    canSend,
    /** The job moved on: why, in place of the send. */
    changed: changed ? changedWords(newTech, lost.changedWords(here)) : null,
    /** Under `changed`: who has the job now. */
    newTech,
    failed,
    asking,
    notice: landedHere && noticeOf(landedHere, (title, step) => lost.lateWords(here, title, step)),
    late: [
      ...hidden.lines,
      ...late.late.map(
        ({ send: one }): LateFailure => ({
          jobId: one.jobId,
          ...lost.lateWords(one, one.jobTitle, one.failed),
          onClose: () => late.drop(one.jobId),
        }),
      ),
    ],
    onOpen: () => {
      if (detail.state !== "ready") return;
      const { techId, techName } = detail.job;
      setFormTech({ techId, techName });
      setTyped((now) => (now && anotherTech ? forAnotherTech(now) : (now ?? START_CLOSE)));
      // The last failure and its Try again were about the last tech's close.
      if (anotherTech) setFailed(null);
      setLandedHere(null);
      setOpen(true);
    },
    /** Back or Cancel: what was typed stays for this job, and whose job it was. */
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
    /** The same body and key again, unless the amount changed meanwhile. */
    onRetry: () => send(saidYesTo(failed?.confirmed ?? null, close)),
    onCloseAnyway: () => send(true),
    onKeepForm: () => setAsking(false),
  };
}

export type CloseJobView = ReturnType<typeof useCloseJob>;
