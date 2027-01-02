// Everything the open job's panel reads and does: its detail, money, tech share, who can take it,
// close, cancel, edit and resend. Any page can open a job with it (Jobs, Customers, Team, B469).
import { type JobListItem, markPaidShown } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useBusinesses, useUserId } from "../../auth";
import { useIsNewLook } from "../../new-look";
import { myBusinessesQuery } from "../../ui";
import { jobMoneyQuery } from "../api";
import { chooseTechShown, holderOf, mayMove } from "../assign";
import { type CancelView, useCancel } from "./use-cancel";
import { type ChooseTechView, useChooseTech } from "./use-choose-tech";
import { useCloseJob } from "./use-close-job";
import { type ClosePhotoView, useClosePhoto } from "./use-close-photo";
import { type CorrectionView, useCorrection } from "./use-correction";
import { type EditJobView, useEditJob } from "./use-edit-job";
import { isRefused, type JobDetailView, useJobDetail } from "./use-job-detail";
import { useJobShare } from "./use-job-share";
import { useMarkJobPaid } from "./use-mark-job-paid";
import { useOpenJob } from "./use-open-job";
import { useOwnStep } from "./use-own-step";
import { useResend } from "./use-resend";
import { useSendFree } from "./use-send-free";

export type JobPanelAsk = {
  businessId: string | null;
  /** The open job; null keeps the hook asking nothing, but a late failure still finds its banner. */
  selectedId: string | null;
  /** The open job's row in the page's list now, never a copy. */
  listed: JobListItem | undefined;
  /** When that list was read (`dataUpdatedAt`): a detail read later wins over the row. */
  listedAt: number;
  /** The business's; null until known. */
  timeZone: string | null;
};

const receiptOf = (businessId: string | null, actions: readonly string[]) =>
  businessId === null ? undefined : { businessId, actions };

const readJob = (detail: JobDetailView) => (detail.state === "ready" ? detail.job : null);

/** The business to ask a done job's split and photo in; null for an imported job, which has none (B856). */
const closedIn = (
  businessId: string | null,
  row: JobListItem | undefined,
  read: ReturnType<typeof readJob>,
) => (row?.imported || read?.imported ? null : businessId);

/** Null: no money yet, not theirs to see, or not read. */
function useSavedMoney(
  businessId: string | null,
  jobId: string | null,
  detail: JobDetailView,
  correction: CorrectionView,
) {
  const isRead = detail.state === "ready" && !isRefused(detail) && !detail.job.notPaid;
  const { data } = useQuery({
    ...jobMoneyQuery(businessId, jobId),
    enabled: correction.shown && isRead,
  });
  return (isRead && data) || null;
}

type Checks = {
  choose: ChooseTechView;
  cancel: CancelView;
  correction: CorrectionView;
  edit: EditJobView;
  closePhoto: ClosePhotoView;
};

/** Closes what lies over the panel for good once the job is refused (B733): read again, none comes back. */
function useNoChecks(refused: boolean, checks: Checks) {
  // After every draw: an answer that comes while it is refused opens none either.
  useEffect(() => {
    if (!refused) return;
    const { choose, cancel, correction, edit, closePhoto } = checks;
    choose.onPickAnother();
    choose.move?.onNo();
    if (cancel.open) cancel.onClose();
    if (correction.shown) correction.onCancelParts();
    edit.onChangeTime();
    closePhoto.onCloseOverlay();
  });
}

export function useJobPanel({ businessId, selectedId, listed, listedAt, timeZone }: JobPanelAsk) {
  const businesses = useBusinesses();
  const detail = useJobDetail(businessId, selectedId);
  // The list may drop the job while its panel is open.
  const selected = useOpenJob(businessId, selectedId, listed, listedAt, detail, timeZone);
  // The open business's actions, for display only; the API checks each call.
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  const read = readJob(detail);
  const closedBusinessId = closedIn(businessId, selected, read);
  const correction = useCorrection(closedBusinessId, selected, actions);
  // B1011: the customer's own lines of a done job; the same read as an open job's row makes (use-open-job.ts).
  const savedMoney = useSavedMoney(closedBusinessId, selectedId, detail, correction);
  // B296: an open job's tech share; `team.manage` is for display only, the API decides.
  const status = (read ?? selected)?.status;
  const techId = (read ?? selected)?.techId ?? null;
  const share = useJobShare(businessId, selectedId, status, actions, techId);

  // B374: Who can take it, Send and Resend; `job.assign` is for display only, the API checks each call.
  const canAssign = actions.includes("job.assign");
  const resend = useResend(businessId, selected ?? null);
  const choose = useChooseTech(
    businessId,
    selected ?? null,
    status !== undefined && chooseTechShown(status, canAssign),
    holderOf(read, actions),
    mayMove(actions),
  );
  const sendFree = useSendFree(businessId, selected ?? null);
  // B227: Cancel job; `job.cancel` is for display only, the API decides.
  const canCancel = actions.includes("job.cancel");
  const cancel = useCancel(businessId, selected ?? null);
  const userId = useUserId();
  // B273: Edit job; `job.create` is for display only, the API decides.
  const edit = useEditJob(businessId, selectedId, detail, actions);
  // B321: Close the job; `job.close` is for display only, the API decides.
  const close = useCloseJob(businessId, selected ?? null, detail, actions, userId);
  const jobPaid = {
    ...useMarkJobPaid(businessId, userId, isRefused(detail)),
    shown: markPaidShown(read, actions, userId),
  };
  // B314: a done job's close photo, asked when its drawer opens.
  const closePhoto = useClosePhoto(closedBusinessId, selectedId, status, timeZone ?? "UTC");
  useNoChecks(isRefused(detail), { choose, cancel, correction, edit, closePhoto });

  const isNewLook = useIsNewLook();
  const ownStep = useOwnStep(businessId);

  // B686: only the text to a customer who got no message has the business's name.
  const isUntold = detail.state === "ready" && detail.job.customerNotTold === true;
  const names = useQuery({ ...myBusinessesQuery, enabled: isUntold });
  const businessName = names.data?.businesses.find((one) => one.id === businessId)?.name ?? null;

  return {
    openJob: selected,
    detail,
    correction,
    savedMoney,
    share,
    canAssign,
    resend,
    choose,
    sendFree,
    canCancel,
    cancel,
    edit,
    close,
    jobPaid,
    closePhoto,
    /** B717: Send receipt on a done job; the API decides. */
    receiptOf: receiptOf(businessId, actions),
    /** The business whose jobs may have an Estimate (B334) and an Invoice card (B336): `job.close`, else null. */
    documentsOf: actions.includes("job.close") ? businessId : null,
    /** Holds `customer.view`: a job with no customer is then an erased one. */
    canSeeCustomer: actions.includes("customer.view"),
    userId,
    businessName,
    /** B905: tabs, gray cards and the short close; off, the panel is as it was. */
    isNewLook,
    /** On my way and I'm here on the person's own job (B905). */
    ownStep,
    /** Every call that failed after its panel closed: for `LateAssigns`. */
    late: [
      ...choose.late,
      ...sendFree.late,
      ...resend.late,
      ...cancel.late,
      ...close.late,
      ...correction.late,
      ...edit.late,
    ],
  };
}

export type JobPanelView = ReturnType<typeof useJobPanel>;
