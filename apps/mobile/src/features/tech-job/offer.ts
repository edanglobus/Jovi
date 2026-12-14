// What the offer screens show and do with answers (F2). The API decides; this only sorts.
import {
  type ApiResult,
  type BusinessActions,
  type DateFormat,
  formatDate,
  type Job,
  type JobContact,
  type JobWork,
  type Notification,
  type OfferView,
} from "@jovi/shared";

export type OfferCard =
  /** `when` null means now. Never an address or phone: they come only after accepting (F2). */
  | { kind: "open"; jobType: string; urgent: boolean; when: string | null }
  /** The tech already won it: show the job screen. */
  | { kind: "accepted" }
  /** Taken, declined or canceled: no Accept button. */
  | { kind: "gone" };

export function offerCard(offer: OfferView, zone: DateFormat): OfferCard {
  switch (offer.state) {
    case "open":
      return {
        kind: "open",
        jobType: offer.jobType.name,
        urgent: offer.urgent,
        when: offer.scheduledAt === null ? null : formatDate(offer.scheduledAt, zone),
      };
    case "accepted":
      return { kind: "accepted" };
    default:
      return { kind: "gone" };
  }
}

type Failed = { kind: "failed"; error: { code: string; message: string } };

export type AcceptOutcome =
  | { kind: "accepted" }
  /** 409 job_taken: someone else was first (F2 "Job taken"). */
  | { kind: "taken" }
  | { kind: "gone" }
  /** No network: accepting needs a live connection and is never kept for later (F15). */
  | { kind: "accept_offline" }
  | Failed;

export function acceptOutcome(result: ApiResult<unknown>): AcceptOutcome {
  if (result.ok) return { kind: "accepted" };
  const { code, message } = result.error;
  switch (code) {
    case "job_taken":
      return { kind: "taken" };
    case "not_found":
      return { kind: "gone" };
    case "service_unavailable":
      return { kind: "accept_offline" };
    default:
      return { kind: "failed", error: { code, message } };
  }
}

/** The text key for an offline answer on the offer screen, or null for any other answer. */
export function offlineText(
  answer: { kind: string } | null,
): "techJob.acceptOffline" | "techJob.offline" | null {
  if (answer?.kind === "accept_offline") return "techJob.acceptOffline";
  if (answer?.kind === "offline") return "techJob.offline";
  return null;
}

export type DeclineOutcome = { kind: "done" } | { kind: "offline" } | Failed;

/** Pass: an offer that was already answered or is gone needs nothing more, so the tech goes back. */
export function declineOutcome(result: ApiResult<unknown>): DeclineOutcome {
  if (result.ok) return { kind: "done" };
  const { code, message } = result.error;
  if (code === "offer_answered" || code === "not_found") return { kind: "done" };
  if (code === "service_unavailable") return { kind: "offline" };
  return { kind: "failed", error: { code, message } };
}

export interface OfferRow {
  jobId: string;
  businessId: string;
  sentAt: string;
}

/** The tech's job offers from their notifications: one row per job, newest first. */
export function offerRows(notifications: readonly Notification[]): OfferRow[] {
  const seen = new Set<string>();
  const rows: OfferRow[] = [];
  const newestFirst = [...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const note of newestFirst) {
    if (note.category !== "job_offer" || note.jobId === null || seen.has(note.jobId)) continue;
    seen.add(note.jobId);
    rows.push({ jobId: note.jobId, businessId: note.businessId, sentAt: note.createdAt });
  }
  return rows;
}

export interface AcceptStep {
  outcome: AcceptOutcome;
  /** What the job screen shows at once: the answer holds the job and who to call. */
  work: JobWork | null;
  /** "job": replace the offer screen with the job screen. */
  open: "job" | null;
}

export function afterAccept(
  result: ApiResult<{ job: Job; customer: JobContact }>,
  jobType: OfferView["jobType"],
): AcceptStep {
  const outcome = acceptOutcome(result);
  if (!result.ok) return { outcome, work: null, open: null };
  return { outcome, work: { ...result.value, jobType }, open: "job" };
}

export interface DeclineStep {
  outcome: DeclineOutcome;
  /** Go back to Today and read the offer and the offers list again. */
  goBack: boolean;
}

export function afterDecline(result: ApiResult<unknown>): DeclineStep {
  const outcome = declineOutcome(result);
  return { outcome, goBack: outcome.kind === "done" };
}

/** Only people who accept jobs get offers (Today shows them the list); the API checks again. */
export const acceptsJobs = (businesses: BusinessActions): boolean =>
  Object.values(businesses).some((actions) => actions.includes("job.accept"));
