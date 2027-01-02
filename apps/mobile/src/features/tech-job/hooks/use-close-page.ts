// Close the job on one page (B353): the form, the split the API works out, the photo, and what Close
// job does. The rules are in ../close-form.ts and ../close-preview.ts; the send is use-close-job.ts.
// Spec: agent-os/specs/2026-12-22-0900-ux-review
import {
  cleanLines,
  type JobWork,
  orRefused,
  type PaymentMethod,
  seesOwnOnly,
  unlessRefused,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSignedIn } from "../../auth";
import { useJobSource } from "../../job-source";
import { readSavedJobWork } from "../../my-schedule";
import {
  answeredWith,
  type CloseChoice,
  type CloseForm,
  canGoOn,
  closeBody,
  emailFrom,
  emptyCloseForm,
  nextAction,
  noPart,
  pickMethod,
  pickNotPaid,
  type TypedPart,
  withQuote,
} from "../close-form";
import { hasPhotoRow } from "../close-photo";
import { asksWhoPaid } from "../close-preview";
import { jobWorkReadOptions } from "../job-details";
import { type HeldWork, workKeyFor } from "../moved-job";
import type { SeenTech } from "../owner-split";
import type { CloseMode } from "../routes";
import { useCloseJob } from "./use-close-job";
import { useClosePhoto } from "./use-close-photo";
import { useClosePreview } from "./use-close-preview";
import { useCloseTax } from "./use-close-tax";

/** What the page needs of the job; no rate is null, or missing in an older saved copy. */
export type PageJob = Pick<JobWork["job"], "quotedPriceCents" | "taxBasisPoints"> & {
  jobType?: { name: string };
  /** Null: not theirs to see. */
  customer?: { name: string | null } | null;
  /** Null: nobody said where they came from. */
  leadSource?: JobWork["job"]["leadSource"];
};

export function useClosePage(
  businessId: string,
  jobId: string,
  mode: CloseMode,
  /** Set when an owner closes a tech's job (B522); null: the person closes their own. */
  seen: SeenTech | null = null,
  /** The job's tax rate and told price, from the page that opened this one; undefined: read here. */
  pageJob?: PageJob,
  /** Only how they paid is asked, and the answer closes the job (B903). The saved email isn't shown, so it isn't sent. */
  isAsking = false,
) {
  const userId = useSignedIn()?.userId ?? null;
  const hasShare = useHasShare(businessId);
  const techId = seen?.techId ?? userId;
  const { work, isReading } = useOpenJob({
    businessId,
    jobId,
    userId,
    needsJob: mode === "done" && pageJob === undefined,
  });
  const { send, outcome, savedBody, savedState, clearOutcome } = useCloseJob(businessId, jobId);
  const [form, setForm] = useState(() => ({
    ...emptyCloseForm(),
    email: work ? emailFrom(work) : "",
  }));
  const [part, setPart] = useState<TypedPart>(noPart);
  const [partsOpen, setPartsOpen] = useState(false);
  const [partWaits, setPartWaits] = useState(false);
  const [reason, setReason] = useState("");
  const [triedReason, setTriedReason] = useState(false);
  const [askConfirm, setAskConfirm] = useState(false);
  /** The price the parts question was about: a yes is good for that one only. */
  const [askedFor, setAskedFor] = useState("");
  const priceTold = (pageJob ?? work?.job)?.quotedPriceCents ?? null;
  const { filled, tax, waits } = useCloseTax({
    businessId,
    userId,
    jobRate: mode === "canceled" ? undefined : jobRateOf(pageJob ?? work?.job),
    isJobReading: isReading,
    form: withQuote(form, priceTold),
  });
  const names = useNames(pageJob, work);
  const preview = useClosePreview(businessId, jobId, toPreview(filled, isAsking), techId);
  const photo = useClosePhoto();
  const source = useSource(businessId, jobId, pageJob ?? work?.job);

  const sendClose = (confirmed: boolean, done = filled) => {
    const choice: CloseChoice =
      mode === "canceled"
        ? { kind: "canceled", reason }
        : { kind: "done", form: isAsking ? { ...done, email: "" } : done };
    const body = closeBody(businessId, choice, confirmed, techId);
    if (!body) return;
    const withPhoto = hasPhotoRow(mode) ? photo.takeForClose() : null;
    send.mutate({ body, photo: withPhoto, onPhotoLost: photo.lost });
  };
  const onAnswer = (answer: (form: CloseForm) => CloseForm) => {
    const answered = answer(filled);
    clearOutcome();
    setForm(answer);
    setAskedFor(askedKey(answered));
    if (nextAction(answered, part) === "confirm") setAskConfirm(true);
    else sendClose(false, answered);
  };
  return {
    isReading,
    number: work?.job.number ?? null,
    techName: seen?.name ?? null,
    asksWhoPaid: asksWhoPaid(preview.view, { isForTech: seen !== null, hasShare }),
    ...names,
    /** As typed; `filled` has the price and the tax rate it starts with. */
    form,
    filled,
    priceTold,
    tax,
    setForm,
    part,
    setPart: (next: TypedPart) => {
      setPartWaits(false);
      setPart(next);
    },
    partWaits,
    partsOpen,
    setPartsOpen,
    reason,
    setReason,
    reasonNeeded: triedReason && cleanLines(reason) === "",
    preview,
    photo,
    source,
    outcome,
    savedBody,
    savedState,
    sending: send.isPending,
    canSend: mode === "canceled" || (canGoOn(filled) && !waits && photo.state.kind !== "working"),
    /** The F4 question: asked before sending, or when the API says the parts cost more (409). */
    asksConfirm: askedFor === askedKey(filled) && (askConfirm || outcome?.kind === "confirm_parts"),
    onClose: () => {
      clearOutcome();
      setTriedReason(true);
      setAskedFor(askedKey(filled));
      const action = mode === "canceled" ? "send" : nextAction(filled, part);
      if (action === "part_waits") {
        setPartWaits(true);
        setPartsOpen(true);
      } else if (action === "confirm") setAskConfirm(true);
      else sendClose(false);
    },
    /** How they paid is the last answer: the job closes with it. */
    onPaid: (method: PaymentMethod) => onAnswer((asked) => answeredWith(asked, method)),
    onNotPaid: () => onAnswer((asked) => pickNotPaid(asked, true)),
    onConfirm: (yes: boolean) => {
      setAskConfirm(false);
      clearOutcome();
      if (yes) sendClose(true);
    },
  };
}

/** Saved by itself (B1050). Null: not known here, so it isn't asked over one that may be there. */
function useSource(
  businessId: string,
  jobId: string,
  job: Pick<PageJob, "leadSource"> | undefined,
) {
  const read = job?.leadSource;
  const source = useJobSource(businessId, jobId, read ?? null);
  return read === undefined ? null : source;
}

const askedKey = ({ amountText, feeText }: CloseForm) => `${amountText} ${feeText}`;

/** Null and undefined: no name, or not known here. `jobName`: what the receipt calls the job. */
function useNames(pageJob: PageJob | undefined, work: JobWork | null | undefined) {
  const now = namesOf(pageJob, work);
  const [kept, setKept] = useState(now);
  // A closed job leaves the saved ones: its page still says what it was.
  if (now.jobName !== undefined && now.jobName !== kept.jobName) setKept(now);
  return now.jobName === undefined ? kept : now;
}

const namesOf = (pageJob: PageJob | undefined, work: JobWork | null | undefined) => ({
  customerName: pageJob?.customer?.name ?? work?.customer.name ?? null,
  jobName: pageJob?.jobType?.name ?? work?.jobType?.name,
});

/** A tech, who shares the price with the business. */
const useHasShare = (businessId: string) =>
  seesOwnOnly(useSignedIn()?.businesses[businessId] ?? []);

export type ClosePage = ReturnType<typeof useClosePage>;

/** What they keep is the same however the customer paid, so it shows before the answer. */
const toPreview = (form: CloseForm, isAsking: boolean) =>
  isAsking ? pickMethod(form, "cash") : form;

/** null: nobody set one; undefined: not known here, so the saved rate must not take its place. */
const jobRateOf = (job: PageJob | undefined) => (job ? (job.taxBasisPoints ?? null) : undefined);

/**
 * The job as the job page under this sheet holds it: its number, saved email and tax rate. Read here
 * when Close was pressed on Today, which has no job page under it.
 */
function useOpenJob(input: {
  businessId: string;
  jobId: string;
  userId: string | null;
  needsJob: boolean;
}): { work: JobWork | null; isReading: boolean } {
  const { businessId, jobId, userId, needsJob } = input;
  const read = useQuery({
    queryKey: workKeyFor(userId ?? undefined, businessId, jobId),
    queryFn: (): Promise<HeldWork> =>
      orRefused(() => readSavedJobWork(userId ?? "", businessId, jobId)),
    ...jobWorkReadOptions,
    // What the job page holds is used as it is.
    staleTime: Number.POSITIVE_INFINITY,
    enabled: needsJob && userId !== null,
  });
  return {
    work: unlessRefused(read.data)?.value ?? null,
    isReading: !read.data && read.isFetching && read.failureCount === 0,
  };
}
