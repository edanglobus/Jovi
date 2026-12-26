// Close the job on one page (B353): the form, the split the API works out, the photo, and what Close
// job does. The rules are in ../close-form.ts and ../close-preview.ts; the send is use-close-job.ts.
// Spec: agent-os/specs/2026-12-22-0900-ux-review
import { cleanLines, type JobWork } from "@jovi/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSignedIn } from "../../auth";
import type { Read } from "../../my-schedule";
import {
  type CloseChoice,
  canGoOn,
  closeBody,
  emailFrom,
  emptyCloseForm,
  nextAction,
  noPart,
  type TypedPart,
} from "../close-form";
import { hasPhotoRow } from "../close-photo";
import { workKeyFor } from "../moved-job";
import type { SeenTech } from "../owner-split";
import type { CloseMode } from "../routes";
import { useCloseJob } from "./use-close-job";
import { useClosePhoto } from "./use-close-photo";
import { useClosePreview } from "./use-close-preview";
import { useCloseTax } from "./use-close-tax";

export function useClosePage(
  businessId: string,
  jobId: string,
  mode: CloseMode,
  /** Set when an owner closes a tech's job (B522); null: the person closes their own. */
  seen: SeenTech | null = null,
  /** The job's tax rate from the page that opened this one (B720); undefined: the job page holds it. */
  pageRate?: number | null,
) {
  const userId = useSignedIn()?.userId ?? null;
  const techId = seen?.techId ?? userId;
  const work = useOpenJob(businessId, jobId, userId);
  const { send, outcome, savedBody, clearOutcome } = useCloseJob(businessId, jobId);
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
  const { filled, tax, waits } = useCloseTax({
    businessId,
    userId,
    jobRate: mode === "canceled" ? undefined : jobRateOf(pageRate, work),
    form,
  });
  const preview = useClosePreview(businessId, jobId, filled, techId);
  const photo = useClosePhoto();

  const sendClose = (confirmed: boolean) => {
    const choice: CloseChoice =
      mode === "canceled" ? { kind: "canceled", reason } : { kind: "done", form: filled };
    const body = closeBody(businessId, choice, confirmed, techId);
    if (!body) return;
    const withPhoto = hasPhotoRow(mode) ? photo.takeForClose() : null;
    send.mutate({ body, photo: withPhoto, onPhotoLost: photo.lost });
  };
  return {
    number: work?.job.number ?? null,
    techName: seen?.name ?? null,
    /** As typed; `filled` has the tax rate it starts with. */
    form,
    filled,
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
    outcome,
    savedBody,
    sending: send.isPending,
    canSend: mode === "canceled" || (canGoOn(filled) && !waits && photo.state.kind !== "working"),
    /** The F4 question: asked before sending, or when the API says the parts cost more (409). */
    asksConfirm: askConfirm || outcome?.kind === "confirm_parts",
    onClose: () => {
      clearOutcome();
      setTriedReason(true);
      const action = mode === "canceled" ? "send" : nextAction(filled, part);
      if (action === "part_waits") {
        setPartWaits(true);
        setPartsOpen(true);
      } else if (action === "confirm") setAskConfirm(true);
      else sendClose(false);
    },
    onConfirm: (yes: boolean) => {
      setAskConfirm(false);
      clearOutcome();
      if (yes) sendClose(true);
    },
  };
}

export type ClosePage = ReturnType<typeof useClosePage>;

/** null: nobody set one; undefined: not known here, so the saved rate must not take its place. */
const jobRateOf = (pageRate: number | null | undefined, work: JobWork | null) =>
  pageRate !== undefined || !work ? pageRate : (work.job.taxBasisPoints ?? null);

/** The job as the job page under this sheet holds it: its number and the saved email. */
function useOpenJob(businessId: string, jobId: string, userId: string | null): JobWork | null {
  const queryClient = useQueryClient();
  const read = queryClient.getQueryData<Read<JobWork>>(
    workKeyFor(userId ?? undefined, businessId, jobId),
  );
  return read?.value ?? null;
}
