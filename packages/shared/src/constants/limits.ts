// Caps, defaults and windows the API and the app both use (constants-and-text.md).

/** Split a new business starts with (product-spec F18). */
export const DEFAULT_TECH_PERCENT = 35;

/** Days an invite link works (product-spec 8.6). */
export const INVITE_DAYS = 7;

/** Upper limit for one amount or part line: $100,000. A typo, not a real job, above it. */
export const MAX_CLOSE_CENTS = 10_000_000;

/** Characters in the name of a part on a job. */
export const MAX_PART_NAME = 100;

/** Digits in a sign-in SMS code (login spec). */
export const SMS_CODE_LENGTH = 6;

/** Seconds before another sign-in code may be asked for (login spec; the API enforces it, B42). */
export const SMS_RESEND_SECONDS = 30;

/** Characters a new password needs, and may have (login spec; the API enforces it, B132). */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Minutes an offered job may wait before the owner is alerted (product-spec F2, ADR 0018). The
 * pg_cron wrapper messaging.sweep_offer_alerts holds the same number (B93).
 */
export const OFFER_ALERT_MINUTES = 5;

/** Minutes before a scheduled job its tech gets a reminder (product-spec F11, v0-acceptance). */
export const JOB_REMINDER_MINUTES = 30;

/** Most days one calendar read covers: a week (product-spec F11 week view). */
export const MAX_CALENDAR_DAYS = 7;

/** Digits of a phone a job search needs before it matches phones (v0-acceptance F10: 4 digits). */
export const PHONE_SEARCH_MIN_DIGITS = 4;

/**
 * How long the apps hold a rarely changing read (job types) before asking again (B179). Not for
 * team, permission or money reads (scale-1000.md): those are read again each time.
 */
export const HELD_READ_MS = 5 * 60_000;

/** Seconds the app offers Undo after a tech adds a job (spec 2026-12-23-0032-tech-adds-job). */
export const UNDO_ADD_SECONDS = 10;

/**
 * Seconds after the save that the API still takes that undo (a slow network), and when the owner's
 * notice goes out: never both. jobs.undo_own_job and jobs.add_own_job hold the same number (B435).
 */
export const UNDO_ADD_TAKEN_SECONDS = 20;
