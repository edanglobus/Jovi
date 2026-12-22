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
  phonePointSchema,
} from "@jovi/shared";
import { isGoneCode } from "./screen-state";
import { type PhoneLocation, READING_TIMEOUT_MS, readWithin } from "./status-point";

export type OfferCard =
  /**
   * `when` null means now. `area` is the city or ZIP; `miles` null: not measured. Never an address
   * or phone: they come only after accepting (F2).
   */
  | {
      kind: "open";
      jobType: string;
      urgent: boolean;
      when: string | null;
      area: string | null;
      miles: number | null;
    }
  /** The tech already won it: show the job screen. */
  | { kind: "accepted" }
  /** Taken, declined or canceled: no Accept button. */
  | { kind: "gone" };

export function offerCard(
  offer: OfferView,
  zone: DateFormat,
  miles: number | null = null,
): OfferCard {
  switch (offer.state) {
    case "open":
      return {
        kind: "open",
        jobType: offer.jobType.name,
        urgent: offer.urgent,
        when: offer.scheduledAt === null ? null : formatDate(offer.scheduledAt, zone),
        area: offer.area,
        miles,
      };
    case "accepted":
      return { kind: "accepted" };
    default:
      return { kind: "gone" };
  }
}

/** Words for the meta line; the screen passes t() texts. */
export interface MetaTexts {
  miles: (miles: number) => string;
  now: string;
}

const englishMeta: MetaTexts = { miles: (miles) => `${miles} mi`, now: "Now" };

/** The parts of "Brooklyn · 2.4 mi · Now" (design Offer / New), skipping the missing ones. */
export function offerMeta(
  card: Extract<OfferCard, { kind: "open" }>,
  texts: MetaTexts = englishMeta,
): string[] {
  const parts: string[] = [];
  if (card.area) parts.push(card.area);
  if (card.miles !== null) parts.push(texts.miles(card.miles));
  parts.push(card.when ?? texts.now);
  return parts;
}

/** The measureOfferDistance call, as the hook makes it. */
export type MeasureMiles = (from: {
  lat: number;
  lng: number;
}) => Promise<ApiResult<{ miles: number | null }>>;

/**
 * About how far the job is (B62). Only when location is already allowed: it never asks. One
 * reading, then the API works out the miles. Any failure: null, and the card shows without it.
 */
export async function offerMiles(
  phone: PhoneLocation,
  measure: MeasureMiles,
): Promise<number | null> {
  try {
    if ((await phone.status()) !== "granted") return null;
    const raw = await readWithin(phone, READING_TIMEOUT_MS);
    const from = raw ? phonePointSchema.safeParse({ lat: raw.lat, lng: raw.lng }) : null;
    if (!from?.success) return null;
    const result = await measure(from.data);
    return result.ok ? result.value.miles : null;
  } catch (error) {
    // The distance is only a hint, so the card goes without it. Logged with a constant text and
    // the error's name only (never the point); Sentry waits on ADR 0005, as search.ts.
    console.warn("offer distance failed", error instanceof Error ? error.name : "unknown");
    return null;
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
  if (isGoneCode(code)) return { kind: "gone" };
  switch (code) {
    case "job_taken":
      return { kind: "taken" };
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
  if (code === "offer_answered" || isGoneCode(code)) return { kind: "done" };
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
  /** What the job screen shows at once. Null: it loads its own data. */
  work: JobWork | null;
  /** "job": replace the offer screen with the job screen. */
  open: "job" | null;
}

export function afterAccept(
  result: ApiResult<{ job: Job; customer: JobContact }>,
  /** Null: accepted from the push, so the offer was not read (B361). */
  jobType: OfferView["jobType"] | null,
): AcceptStep {
  const outcome = acceptOutcome(result);
  if (!result.ok) return { outcome, work: null, open: null };
  if (jobType === null) return { outcome, work: null, open: "job" };
  // The accept answer has no email: null until the work view is read (B133).
  const customer = { ...result.value.customer, email: null };
  // Nor the custom fields' labels: none until then too (B367).
  const work = { ...result.value, customer, jobType, customFieldList: [] };
  return { outcome, work, open: "job" };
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
