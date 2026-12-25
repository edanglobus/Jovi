// The web cancel dialog (B227, design jobs-cancel-job-reason): when Cancel job shows, the
// reasons, the line under the title, the call and what each answer means. Plain so it is tested
// in node; the dialog and hook only show and send. The API decides what may be canceled.
// Spec: agent-os/specs/2026-12-18-2041-web-cancel-reason
import { cleanLines, isGoneCode, type JobStatus } from "@jovi/shared";
import { t } from "../../i18n";
import { isNetworkFailure } from "../ui";

/** The API's reason limit (cancelJob: trimmed, 1 to 300). */
export const CANCEL_OTHER_MAX = 300;

const CHOICES = ["customer_canceled", "found_someone_else", "made_by_mistake", "other"] as const;
export type CancelChoice = (typeof CHOICES)[number];

/** Only an open job, and only with `job.cancel` (display only: the API checks). */
export const cancelShown = (status: JobStatus, canCancel: boolean): boolean =>
  canCancel && status !== "done" && status !== "canceled";

/** The reasons in the design's order. */
export const cancelChoices = (): { value: CancelChoice; label: string }[] =>
  CHOICES.map((value) => ({ value, label: t(`jobs.cancel.${value}`) }));

/** Every open starts on Customer canceled with no Other text. */
export const cancelStart = (): { choice: CancelChoice; other: string } => ({
  choice: "customer_canceled",
  other: "",
});

/** A fixed choice sends its words; Other sends its text made clean. */
export const cancelReason = (choice: CancelChoice, other: string): string =>
  choice === "other" ? cleanLines(other) : t(`jobs.cancel.${choice}`);

/** A cancel needs a reason (F1): off while Other is blank. */
export const cancelSendable = (choice: CancelChoice, other: string): boolean =>
  cancelReason(choice, other).length > 0;

const TAKEN: readonly JobStatus[] = ["accepted", "on_the_way", "arrived"];

/** Names the tech only when someone else holds the job: no one tells you about your own (B108). */
export function cancelLine(
  job: { status: JobStatus; techId: string | null; techName: string | null },
  userId: string | null,
): string {
  const told = TAKEN.includes(job.status) && job.techId !== userId;
  return told && job.techName
    ? t("jobs.cancel.lineTech", { name: job.techName })
    : t("jobs.cancel.line");
}

/** The cancelJob call: the business, the job and the reason, nothing else. */
export const cancelInput = (businessId: string, jobId: string, reason: string) => ({
  params: { jobId },
  body: { businessId, reason },
});

/** The drawer banner after a cancel. */
export const cancelDoneBanner = (techNotified: boolean, techName: string | null): string =>
  techNotified && techName ? t("jobs.cancel.doneTold", { name: techName }) : t("jobs.cancel.done");

export interface CancelFailure {
  message: string;
  /** The dialog closes and the drawer shows the message. */
  closes: boolean;
  /** The job changed or access did: the list and detail read again. */
  readAgain: boolean;
  /** Try again sends the same call. */
  tryAgain: boolean;
}

/** What a failed cancel shows, by error code (null: no answer came). */
export function cancelFailure(code: string | null): CancelFailure {
  if (code === "not_found") {
    return { message: t("jobs.cancel.gone"), closes: true, readAgain: true, tryAgain: false };
  }
  if (code === "illegal_status_change") {
    return { message: t("jobs.cancel.closed"), closes: false, readAgain: true, tryAgain: false };
  }
  if (isGoneCode(code)) {
    return { message: t("jobs.cancel.refused"), closes: false, readAgain: true, tryAgain: false };
  }
  const message = t(isNetworkFailure(code) ? "jobs.cancel.noAnswer" : "jobs.cancel.failed");
  return { message, closes: false, readAgain: false, tryAgain: true };
}

/** A cancel refused after its dialog went (B587): names the job and why. One that may have worked says to look. */
export function lateCancel(job: string, code: string | null): { title: string; reason: string } {
  return { title: t("jobs.cancel.lateFailed", { job }), reason: lateReason(code) };
}

function lateReason(code: string | null): string {
  if (code === "not_found") return t("jobs.cancel.gone");
  if (code === "illegal_status_change") return t("jobs.cancel.closed");
  if (isGoneCode(code)) return t("jobs.cancel.refused");
  if (isNetworkFailure(code)) return t("jobs.cancel.lateNoAnswer");
  return t(code === "internal_error" ? "jobs.cancel.lateMaybe" : "jobs.cancel.lateOther");
}
