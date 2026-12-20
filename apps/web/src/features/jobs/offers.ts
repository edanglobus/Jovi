// The job drawer's offer words (B255, design jobs-and-customers details open): the "No tech has
// accepted yet" banner, the timeline's "Offered to Dani, Mike" and what a Resend answer shows.
// Plain so it is tested in node; the drawer and hook only show and send.
// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras
import type { JobDetail, JobOpenOffer } from "@jovi/shared";
import { t } from "../../i18n";

const MINUTE_MS = 60_000;
/** Names shown on the offered line before "+N". */
const NAMES_SHOWN = 3;

export interface OfferBanner {
  title: string;
  body: string;
  /** Resend shows only with `job.assign` (display only: the API checks it). */
  resend: boolean;
}

/** "just now" under a minute, then "4 min ago", then "2 h ago". */
export function ageText(sentAt: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(sentAt)) / MINUTE_MS);
  if (minutes < 1) return t("jobs.offers.justNow");
  if (minutes < 60) return t("jobs.offers.minutesAgo", { minutes });
  return t("jobs.offers.hoursAgo", { hours: Math.floor(minutes / 60) });
}

/** The banner while the job is offered: how many still asked and since when; else null. */
export function offerBanner(job: JobDetail, now: Date, canAssign: boolean): OfferBanner | null {
  if (job.status !== "offered") return null;
  const newest = job.openOffers.reduce<string | null>(
    (last, offer) => (last === null || offer.sentAt > last ? offer.sentAt : last),
    null,
  );
  return {
    title: t("jobs.offers.title"),
    body:
      newest === null
        ? t("jobs.offers.none")
        : t("jobs.offers.body", { count: job.openOffers.length, age: ageText(newest, now) }),
    resend: canAssign,
  };
}

/** "Offered to Dani, Mike, Carlos +2"; a tech with no name now is left out. Null with no name. */
export function offeredToText(openOffers: readonly JobOpenOffer[]): string | null {
  const names = openOffers.flatMap((offer) => (offer.techName ? [offer.techName] : []));
  if (names.length === 0) return null;
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  const rest = names.length - NAMES_SHOWN;
  return t("jobs.offers.offeredTo", {
    names: rest > 0 ? t("jobs.offers.more", { names: shown, count: rest }) : shown,
  });
}

export interface ResendOutcome {
  message: string;
  /** No answer came: Try again sends the same call. */
  tryAgain: boolean;
  /** The job changed: the detail and the list read again. */
  readAgain: boolean;
}

/** What the banner says after a failed Resend, by error code (null: no answer came). */
export function resendOutcome(code: string | null): ResendOutcome {
  if (code === "no_techs") {
    return { message: t("jobs.offers.noTechs"), tryAgain: false, readAgain: false };
  }
  if (code === "job_not_open") {
    return { message: t("jobs.offers.taken"), tryAgain: false, readAgain: true };
  }
  const noAnswer = code === null || code === "service_unavailable";
  return { message: t("jobs.offers.failed"), tryAgain: noAnswer, readAgain: !noAnswer };
}
