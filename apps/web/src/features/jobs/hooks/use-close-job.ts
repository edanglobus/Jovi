// Close the job in the side panel (B321): what is typed for the open job, its split, and what an
// answer does to the panel. Then the jobs and the money they changed read again (../read-again.ts). The send is in use-close-send.ts,
// words and rules in ../close.ts and @jovi/shared `close-job`.
import {
  type ClosedWords,
  type ClosePlan,
  closedWords,
  isGoneCode,
  type JobClose,
  type JobDetail,
  type JobListItem,
  type JobStatus,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "../../../i18n";
import { myBusinessesQuery, taxRateQuery } from "../../ui";
import {
  amountInvalid,
  type CloseDraft,
  type CloseFailure,
  type CloseRights,
  closeFailure,
  closeOf,
  closeShown,
  customerPays,
  type FailedStep,
  feeInvalid,
  forAnotherTech,
  howOf,
  isQuote,
  mayHaveSaved,
  nextStep,
  type PayAnswer,
  partWaitsFailure,
  payWith,
  photoFailure,
  START_CLOSE,
  taxInvalid,
  withQuote,
  withRate,
} from "../close";
import { type Change, fieldsOf } from "../close-fields";
import { jobTitle, techFirstName } from "../jobs";
import { readMoneyAgain } from "../read-again";
import { useClosePreview } from "./use-close-preview";
import { type CloseSend, useCloseSend } from "./use-close-send";
import { useFinishedPhoto } from "./use-finished-photo";
import { useHiddenClose } from "./use-hidden-close";
import { isRefused, type JobDetailView, jobDetailKey } from "./use-job-detail";
import { type LateFailure, useLateFailures } from "./use-late-failures";
import { placeOf, useLostCloses } from "./use-lost-closes";

/** On top of the job, once its form is gone: it closed, or an older try failed. */
export type CloseNotice = {
  done: boolean;
  title: string;
  body: string;
  /** Their own job in a few words, for the new look (B905); null: a tech's, or not closed. */
  own: ClosedWords | null;
};

/** `confirmed`: the close they said yes to, when they did. */
type Failed = CloseFailure & { confirmed: ClosePlan | null };

/** The yes was to these parts above this amount: the quote may have changed it meanwhile. */
const saidYesTo = (confirmed: ClosePlan | null, close: ClosePlan | null) =>
  confirmed !== null &&
  confirmed.amountCents === close?.amountCents &&
  confirmed.parts === close.parts;

/** What came of a send, on this job: its words follow what is known by then. */
type Landed =
  | { done: true; isPaid: boolean; own: ClosedWords | null }
  | { done: false; jobTitle: string; failed: FailedStep };

/** Whose job it was when the form opened: the split, the money and the parts are theirs. */
type FormTech = Pick<JobDetail, "techId" | "techName">;

/** The job as last read; no status until it is. */
const jobNow = (detail: JobDetailView) =>
  detail.state === "ready"
    ? {
        status: detail.job.status,
        quote: detail.job.quotedPriceCents,
        rate: detail.job.taxBasisPoints ?? null,
      }
    : { status: null, quote: null, rate: null };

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

/** The form names the business; of the signed-in person's job it is read before Close is pressed: is it
 * theirs too? */
const asksBusiness = (isOpen: boolean, detail: JobDetailView, userId: string | null) =>
  isOpen || (detail.state === "ready" && userId !== null && detail.job.techId === userId);

/** Who the form names: no one once the job is refused. */
const techToName = (detail: JobDetailView, tech: FormTech | null) =>
  isRefused(detail) ? null : tech;

/** Can't be closed any more, or no longer theirs to read: the form opened from a job that was read. */
const isGone = (detail: JobDetailView, status: JobStatus | null, rights: CloseRights) =>
  detail.state === "error" || isRefused(detail) || (status !== null && !closeShown(status, rights));

/** The quote and tax rate as last read. `onNew` runs during render when one of them is another. */
function useQuote(detail: JobDetailView, onNew: () => void) {
  const { status, quote, rate } = jobNow(detail);
  const [kept, setKept] = useState({ quote, rate });
  if (status !== null && (quote !== kept.quote || rate !== kept.rate)) {
    setKept({ quote, rate });
    onNew();
  }
  return { status, ...(isRefused(detail) ? { quote: null, rate: null } : kept) };
}

/**
 * The draft with what it starts with, until typed: the quote, and the job's tax rate or else the
 * business's. `waits` while that rate is read.
 */
function useStarts(
  businessId: string | null,
  typed: CloseDraft | null,
  job: { quote: number | null; rate: number | null },
) {
  const saved = useQuery({
    ...taxRateQuery(businessId ?? ""),
    enabled: typed !== null && businessId !== null && job.rate === null,
  });
  return {
    draft: typed && withRate(withQuote(typed, job.quote), job.rate ?? saved.data ?? null),
    // A slow read must not close a job without its tax. A failed one leaves the field empty and says so.
    rateUnread: typed?.taxTyped === false && saved.isError,
    waits: typed?.taxTyped === false && saved.isFetching && saved.data === undefined,
  };
}

const closeNow = (businessId: string | null, draft: CloseDraft | null, tech: FormTech | null) =>
  businessId === null || draft === null ? null : closeOf(businessId, draft, tech);

const looksOf = (draft: CloseDraft | null, quote: number | null) => ({
  invalid: draft !== null && amountInvalid(draft),
  taxInvalid: draft !== null && taxInvalid(draft),
  feeInvalid: draft !== null && feeInvalid(draft),
  sameAsQuote: draft !== null && isQuote(draft, quote),
  how: draft && howOf(draft),
});

const isPaidNow = (detail: JobDetailView) =>
  detail.state === "ready" && detail.job.status === "done" && !detail.job.notPaid;

function noticeOf(
  landed: Landed | null,
  detail: JobDetailView,
  words: (title: string, step: FailedStep) => { title: string; reason: string },
): CloseNotice | null {
  if (landed === null) return null;
  if (landed.done) {
    // Marked paid since: "not paid" is no longer true.
    if (!landed.isPaid && isPaidNow(detail)) return null;
    return landed.isPaid
      ? { done: true, title: t("jobs.close.closed"), body: "", own: landed.own }
      : {
          done: true,
          title: t("jobs.close.closedNotPaid"),
          body: t("jobs.close.closedNotPaidBody"),
          own: null,
        };
  }
  const { title, reason } = words(landed.jobTitle, landed.failed);
  return { done: false, title, body: reason, own: null };
}

/** Who is who in the form's words, also while a name is not known. */
const namesOf = (tech: FormTech | null, business: { name: string } | undefined) => ({
  techName: (tech && techFirstName(tech)) ?? t("jobs.money.theTech"),
  businessName: business?.name ?? t("jobs.close.theBusiness"),
});

/** Null: no name, or not theirs to see. */
const customerNameOf = (detail: JobDetailView) =>
  detail.state === "ready" ? (detail.job.customer?.name ?? null) : null;

/** Null: not read, or not theirs to see. */
const sourceJobOf = (detail: JobDetailView) => (detail.state === "ready" ? detail.job : null);

const jobNameOf = (job: JobListItem | null) => job?.jobType.name ?? null;

/** An owner on their own job is the business, which keeps it all (B641). */
export const isOwnersOwn = (
  business: { owner: boolean } | undefined,
  tech: Pick<FormTech, "techId"> | null,
  userId: string | null,
) => business?.owner === true && tech !== null && tech.techId === userId;

/** The form that opened stays: a price typed into it must not bring the question back over it. */
function useStaysFull(
  is: { isOpen: boolean; question: object | null; isFull: boolean },
  setIsFull: (next: boolean) => void,
) {
  if (is.isOpen && is.question === null && !is.isFull) setIsFull(true);
}

/** Kept from the last time, and not in the question: it must be seen before it is sent. */
const saysMore = (kept: CloseDraft | null, photo: unknown) =>
  photo !== null ||
  (kept !== null &&
    (kept.amountTyped ||
      kept.taxTyped ||
      kept.fee.trim() !== "" ||
      kept.parts.length > 0 ||
      kept.nextTime.trim() !== ""));

const paidWith = (draft: CloseDraft | null, answer: PayAnswer) => draft && payWith(draft, answer);

const atPartsOf = (draft: CloseDraft, atParts: boolean) =>
  atParts ? { ...draft, partsOpen: true } : draft;

/** What is theirs of their own job; null: a tech's. */
const ownWords = (close: ClosePlan, money: JobClose["money"], userId: string | null) =>
  money !== null && close.techId === userId ? closedWords(money, t) : null;

/** All there is to ask is how the customer paid: their own job, with a price and a tax that can be read (B905).
 * Null: the whole form. */
function questionOf(
  draft: CloseDraft | null,
  is: {
    open: boolean;
    own: boolean;
    full: boolean;
    rateUnread: boolean;
    rateWaits: boolean;
    mayGo: boolean;
  },
): { paysCents: number; isOff: boolean } | null {
  if (!draft || !is.open || !is.own || is.full || is.rateUnread) return null;
  const paysCents = customerPays(draft);
  return paysCents === null ? null : { paysCents, isOff: !is.mayGo || is.rateWaits };
}

export function useCloseJob(
  businessId: string | null,
  job: JobListItem | null,
  detail: JobDetailView,
  actions: readonly string[],
  userId: string | null,
) {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  const rights: CloseRights = {
    canClose: actions.includes("job.close"),
    canSeeAll: actions.includes("job.view_all"),
  };
  const [open, setOpen] = useState(false);
  /** Everything a close can say, in place of the one question (B905). */
  const [isFull, setIsFull] = useState(false);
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
    setIsFull(false);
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
  const { status, quote, rate } = useQuote(detail, () => {
    if (typed === null || (typed.amountTyped && typed.taxTyped)) return;
    // Another amount is another send: the last failure and its question were about the old one.
    setFailed(null);
    setAsking(false);
  });
  const { draft, rateUnread, waits: rateWaits } = useStarts(businessId, typed, { quote, rate });
  const sending = jobId !== null && sender.waiting.includes(jobId);
  const isOpen = open && draft !== null;
  const close = closeNow(businessId, isOpen && !rateWaits ? draft : null, formTech);
  const anotherTech = isAnotherTech(detail, formTech);
  // The API would answer with the new tech's split, under the old tech's name.
  const splitShows = !anotherTech && !isRefused(detail);
  const preview = useClosePreview(jobId, splitShows ? close : null);
  const names = useQuery({ ...myBusinessesQuery, enabled: asksBusiness(isOpen, detail, userId) });

  // The split was refused because the job moved on: see how it is now.
  const splitRefused = preview.view.kind === "changed";
  useEffect(() => {
    if (splitRefused) void client.invalidateQueries({ queryKey: ["jobs"] });
  }, [splitRefused, client]);
  const movedOn = splitRefused || anotherTech || isGone(detail, status, rights);
  const changed = gone || (!sending && movedOn);
  const newTech = newTechWords(detail, formTech, rights);
  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });

  function landed(send: CloseSend, { money, notPaid = null }: JobClose) {
    const key = jobDetailKey(send.businessId, send.jobId);
    // At once, so the job never offers a second close while it is read again.
    client.setQueryData<JobDetail>(key, (now) => now && { ...now, status: "done", notPaid });
    lost.forget(send);
    hidden.noteWorked(send);
    if (openPlace.current === placeOf(send)) {
      clear();
      setLandedHere({
        done: true,
        isPaid: notPaid === null,
        own: ownWords(send.close, money, userId),
      });
    }
    void readMoneyAgain(client, send.businessId);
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
    if (mayHaveSaved(code)) void readMoneyAgain(client, send.businessId);
    setFailed({ ...closeFailure(code), confirmed });
  }

  function failedLate(send: CloseSend, step: FailedStep) {
    lost.note(send, step);
    void readMoneyAgain(client, send.businessId);
    if (openPlace.current !== placeOf(send)) {
      late.add({ code: step.code, send: { ...send, failed: step } });
      return;
    }
    // The panel was closed and opened again on this job: its form is a new one.
    setLandedHere({ done: false, jobTitle: send.jobTitle, failed: step });
  }

  const mayGo = !photo.preparing && !sending && !changed;
  const canSend = close !== null && mayGo;
  /** `now`: with an answer that is not in the draft yet. */
  const send = (confirmed: boolean, now = draft) => {
    const close = closeNow(businessId, isOpen && !rateWaits ? now : null, formTech);
    if (!mayGo || close === null || job === null || now === null) return;
    const step = nextStep(now, close, confirmed);
    setAsking(step === "confirm");
    setFailed(step === "part_waits" ? { ...partWaitsFailure(), confirmed: null } : null);
    if (step === "part_waits") setTyped({ ...now, partsOpen: true });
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
  const isOwn = isOwnersOwn(business, formTech, userId);
  const question = questionOf(draft, {
    open: isOpen,
    own: isOwn,
    full: isFull,
    rateUnread,
    rateWaits,
    mayGo,
  });
  useStaysFull({ isOpen, question, isFull }, setIsFull);
  return {
    question,
    onPay: (answer: PayAnswer) => {
      change((now) => payWith(now, answer));
      send(false, paidWith(draft, answer));
    },
    /** `atParts`: opened to say what was used. */
    onFull: (atParts: boolean) => {
      setIsFull(true);
      change((now) => atPartsOf(now, atParts));
    },
    /** For the footer: when Close the job shows. */
    rights,
    open: isOpen,
    draft,
    rateUnread,
    ...looksOf(draft, quote),
    // An owner on their own job is the business, which keeps it all (B641): who has the money, and who
    // paid for a part, is between a tech and the business.
    asksWhoPaid: !isOwn,
    ...namesOf(techToName(detail, formTech), business),
    customerName: customerNameOf(detail),
    /** Its source is saved by itself, not with the close (B1050). */
    sourceJob: sourceJobOf(detail),
    /** What the receipt calls the job. */
    jobName: jobNameOf(job),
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
    notice: noticeOf(landedHere, detail, (title, step) => lost.lateWords(here, title, step)),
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
      setIsFull(saysMore(typed, photo.photo));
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
