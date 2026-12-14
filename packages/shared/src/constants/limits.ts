// Caps, defaults and windows the API and the app both use (constants-and-text.md).

/** Split a new business starts with (product-spec F18). */
export const DEFAULT_TECH_PERCENT = 35;

/** Days an invite link works (product-spec 8.6). */
export const INVITE_DAYS = 7;

/** Upper limit for one amount or part line: $100,000. A typo, not a real job, above it. */
export const MAX_CLOSE_CENTS = 10_000_000;

/** Digits in a sign-in SMS code (login spec). */
export const SMS_CODE_LENGTH = 6;

/** Seconds before another sign-in code may be asked for (login spec; the API enforces it, B42). */
export const SMS_RESEND_SECONDS = 30;

/** Minutes an offered job may wait before the owner is alerted (product-spec F2 "X minutes"). */
export const OFFER_ALERT_MINUTES = 10;

/** Minutes before a scheduled job its tech gets a reminder (product-spec F11, v0-acceptance). */
export const JOB_REMINDER_MINUTES = 30;

/** Most days one calendar read covers: a week (product-spec F11 week view). */
export const MAX_CALENDAR_DAYS = 7;
