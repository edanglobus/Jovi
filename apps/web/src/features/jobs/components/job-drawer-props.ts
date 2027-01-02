// What the job's panel is given: one type for the panel and its tabs, which stand in two files.
import type { JobDetail, JobMoney } from "@jovi/shared";
import type { ReactNode } from "react";
import type { CancelView } from "../hooks/use-cancel";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import type { CloseJobView } from "../hooks/use-close-job";
import type { ClosePhotoView } from "../hooks/use-close-photo";
import type { CorrectionView } from "../hooks/use-correction";
import type { EditJobView } from "../hooks/use-edit-job";
import type { JobDetailView } from "../hooks/use-job-detail";
import type { ShareView } from "../hooks/use-job-share";
import type { MarkJobPaidView } from "../hooks/use-mark-job-paid";
import type { OwnStepView } from "../hooks/use-own-step";
import type { ResendView } from "../hooks/use-resend";
import type { SendFreeView } from "../hooks/use-send-free";

/** Draws the Estimate and Invoice cards; passed in, as they read by themselves and this drawer has no hooks for it. */
export type DocumentCardsOf = (job: JobDetail) => ReactNode;

/** Whose job it is, and what the person may do there: for its receipt and its note for next time. */
export type ReceiptOf = { businessId: string; actions: readonly string[] };

export type JobDrawerProps = {
  detail: JobDetailView;
  /** The owner's amount correction of a done job (B240). */
  correction: CorrectionView;
  /** A done job's saved money, with the customer's own lines (B1011); null: not read. */
  savedMoney?: JobMoney | null;
  /** An open job's tech share and its change (B296); none without `team.manage`. */
  share?: ShareView | undefined;
  /** Who can take it, Send and Resend show only with `job.assign` (display only). */
  canAssign?: boolean;
  resend?: ResendView | undefined;
  choose?: ChooseTechView | undefined;
  sendFree?: SendFreeView | undefined;
  /** B227: Cancel job shows only with `job.cancel` (display only; the API decides). */
  canCancel?: boolean;
  cancel?: CancelView | undefined;
  /** B273: Edit job shows only with `job.create` (display only; the API decides). */
  edit?: EditJobView | undefined;
  /** B321: Close the job shows only with `job.close` (display only; the API decides). */
  close?: CloseJobView | undefined;
  /** Mark paid of a job closed as not paid (B933); `shown`: they may. */
  jobPaid?: (MarkJobPaidView & { shown: boolean }) | undefined;
  /** B314: a done job's photo under Money, and its full size overlay. */
  closePhoto?: ClosePhotoView | undefined;
  /** B717: sends a done job's receipt; the open business's actions, for display only. */
  receiptOf?: ReceiptOf | undefined;
  /** B334, B336: the Estimate and Invoice cards of a job; none without `job.close`. */
  documents?: DocumentCardsOf | undefined;
  /** The signed-in person: never sent an offer, and not named as the tech in the cancel dialog. */
  userId?: string | null;
  /** The business's name, for the text that somebody is on the way (B686); null: not read. */
  businessName?: string | null;
  /** B905: tabs, gray cards and the short close. */
  isNewLook?: boolean;
  /** On my way and I'm here on the person's own job, in the new look. */
  ownStep?: OwnStepView | undefined;
  timeZone: string;
  /** The way back to the person it was opened from (B469); none on Jobs. */
  back?: { label: string; onBack: () => void };
  /** Where the focus goes on closing when what opened the panel is gone. */
  returnTo?: () => HTMLElement | null;
  /** The job is of a business that isn't the page's (B708); `name` null: not read. */
  otherBusiness?: { id: string; name: string | null } | undefined;
  /** Opened from its customer: Details don't link to them, Back does that. */
  isFromCustomer?: boolean;
  onClose: () => void;
};
