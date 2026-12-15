// The job screen's one next step and its links (F3). The API keeps the legal order.
import {
  type ApiResult,
  activeJobStatuses,
  type BusinessActions,
  type Job,
  type JobStatus,
  type MovableStatus,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";

export interface NextStep {
  label: TextKey;
  /** "close": the button opens the close screen (B19) instead of moving the status. */
  to: MovableStatus | "close";
}

export function nextStep(status: JobStatus): NextStep | null {
  switch (status) {
    case "accepted":
      return { label: "techJob.onMyWay", to: "on_the_way" };
    case "on_the_way":
      return { label: "techJob.arrived", to: "arrived" };
    case "arrived":
      return { label: "techJob.closeJob", to: "close" };
    default:
      return null;
  }
}

/** F4: the customer canceled is a way to close any active job. The tech has no cancel of their own (8.6). */
export const canCloseAsCanceled = (status: JobStatus): boolean =>
  (activeJobStatuses as readonly JobStatus[]).includes(status);

/** Show Close job and Customer canceled only to someone who may close here (the API decides). */
export const mayClose = (businesses: BusinessActions, businessId: string): boolean =>
  businesses[businessId]?.includes("job.close") ?? false;

/** B115: a tech gives a job back only before arriving. At arrived they close it instead (F4). */
export const canHandBack = (status: JobStatus): boolean =>
  status === "accepted" || status === "on_the_way";

/**
 * The job screen's buttons: the next step, Customer canceled (needs job.close) and Give job
 * back. `closeWaiting`: a close of this job waits on the phone (F15), so nothing more until it
 * is sent. `moveWaiting`: a move waits; the tech goes on, but a hand-back needs the server.
 */
export function jobButtons(
  status: JobStatus,
  closer: boolean,
  closeWaiting = false,
  moveWaiting = false,
) {
  if (closeWaiting) return { step: null, customerCanceled: false, handBack: false };
  const next = nextStep(status);
  return {
    step: next?.to === "close" && !closer ? null : next,
    customerCanceled: closer && canCloseAsCanceled(status),
    handBack: !moveWaiting && canHandBack(status),
  };
}

export type MoveOutcome =
  | { kind: "moved" }
  /** The server refused or the job is gone: read the job again and show its real status. */
  | { kind: "reload" }
  | { kind: "offline" }
  | { kind: "failed"; error: { code: string; message: string } };

export function moveOutcome(result: ApiResult<unknown>): MoveOutcome {
  if (result.ok) return { kind: "moved" };
  const { code, message } = result.error;
  if (code === "illegal_status_change" || code === "not_found") return { kind: "reload" };
  if (code === "service_unavailable") return { kind: "offline" };
  return { kind: "failed", error: { code, message } };
}

export interface MoveStep {
  outcome: MoveOutcome;
  /** The moved job, to show at once. */
  job: Job | null;
  /** Read the job again: it shows its real status, or "gone" when it is no longer the tech's. */
  reread: boolean;
}

export function afterMove(result: ApiResult<{ job: Job }>): MoveStep {
  const outcome = moveOutcome(result);
  return {
    outcome,
    job: result.ok ? result.value.job : null,
    reread: outcome.kind === "reload",
  };
}

/** Opens the phone's own maps app (no vendor SDK until the Maps key, B82). */
export function directionsUrl(address: string, os: "ios" | "android"): string {
  const place = encodeURIComponent(address);
  return os === "ios" ? `https://maps.apple.com/?daddr=${place}` : `geo:0,0?q=${place}`;
}

export const callUrl = (phone: string): string => `tel:${phone}`;
