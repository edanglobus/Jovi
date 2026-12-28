// The job drawer's offer words (B255, design jobs-and-customers details open): the "No tech has
// accepted yet" banner, the timeline's "Offered to Dani, Mike" and what a Resend answer shows.
// Plain so it is tested in node; the drawer and hook only show and send.
// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras
import { isGoneCode, type JobDetail, type JobOpenOffer } from "@jovi/shared";
import { t } from "../../i18n";
import { assignErrorReason, isNetworkFailure } from "../ui";
import { dayTime } from "./jobs";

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

/** "Dani, Mike, Carlos +2"; a tech with no name now is left out. Null with no name. */
export function offeredNames(openOffers: readonly JobOpenOffer[]): string | null {
  const names = openOffers.flatMap((offer) => (offer.techName ? [offer.techName] : []));
  if (names.length === 0) return null;
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  const rest = names.length - NAMES_SHOWN;
  return rest > 0 ? t("jobs.offers.more", { names: shown, count: rest }) : shown;
}

/** "Offered to Dani, Mike". */
export function offeredToText(openOffers: readonly JobOpenOffer[]): string | null {
  const names = offeredNames(openOffers);
  return names === null ? null : t("jobs.offers.offeredTo", { names });
}

/** Who gave the job back, when, and why in their words (B374); null when no one did. */
export function givenBackText(
  given: JobDetail["givenBack"],
  timeZone: string,
  now: Date,
): { title: string; body: string } | null {
  if (!given) return null;
  return {
    title: given.techName
      ? t("jobs.givenBack", { name: given.techName })
      : t("jobs.givenBackNoName"),
    body: t("jobs.givenBackLine", {
      when: dayTime(given.at, timeZone, now),
      reason: given.reason,
    }),
  };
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

/** The same for a failed Send to the free techs (B374). */
export function sendOutcome(code: string | null): ResendOutcome {
  const outcome = resendOutcome(code);
  if (code === "no_techs" || code === "job_not_open") return outcome;
  return {
    ...outcome,
    message: isGoneCode(code) ? assignErrorReason(code) : t("jobs.send.failed"),
  };
}

/** A send that failed after its panel closed: names the job and why, never a tech (B374). */
export function lateSendFailure(
  job: string,
  code: string | null,
): { title: string; reason: string } {
  const reason =
    code === "no_techs" || code === "job_not_open"
      ? sendOutcome(code).message
      : isGoneCode(code) || isNetworkFailure(code)
        ? assignErrorReason(code)
        : t("jobs.send.lateOther");
  return { title: t("jobs.send.lateFailed", { job }), reason };
}

/** The failed Resend may have reached the techs: look before a second push (B587). */
export const mayBeSent = (code: string | null): boolean =>
  isNetworkFailure(code) || code === "internal_error";

/** A Resend refused after its list went (B587): names the job and why, never a tech. One that may have
 * been sent says to look: a second one is a second push. */
export function lateResend(
  job: string,
  code: string | null,
  namesTech: boolean,
): { title: string; reason: string } {
  return { title: t("jobs.resend.lateFailed", { job }), reason: lateResendReason(code, namesTech) };
}

function lateResendReason(code: string | null, namesTech: boolean): string {
  if (code === "no_techs" || code === "job_not_open") return resendOutcome(code).message;
  if (namesTech) return t("jobs.resend.lateTech");
  if (isGoneCode(code)) return t("calendar.assign.failedGone");
  if (isNetworkFailure(code)) return t("jobs.resend.lateNoAnswer");
  return t(code === "internal_error" ? "jobs.resend.lateMaybe" : "jobs.resend.lateOther");
}
