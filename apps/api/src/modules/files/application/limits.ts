// Upload limits (B202, spec 2026-12-15-1600-upload-limits). Technical defaults, one line each to
// change. The API sends the pending caps to files.start_upload; the start rate is in
// the shared rate limit store.

/** New file ids one person may start in one window (retries of a started id spend none, B223). */
export const ATTACHMENT_STARTS_PER_USER = 60;
export const ATTACHMENT_START_WINDOW_MS = 15 * 60 * 1000;
/** Free retries of one started id in the window (B223): the phone's outbox rounds for one file. */
export const ATTACHMENT_RETRIES_PER_ID = 10;
/** Pending (started, not finished) files of one person on one job. */
export const MAX_PENDING_PER_JOB = 20;
/** Pending files of one person in one business, all jobs. */
export const MAX_PENDING_PER_USER = 50;
/** Only pending files started in the last this many hours count. */
export const PENDING_COUNT_HOURS = 24;

/** New logo ids one person may start in one window (B148, as B202); retries spend none. */
export const LOGO_STARTS_PER_USER = 10;
export const LOGO_START_WINDOW_MS = 60 * 60 * 1000;
/** Free retries of one started logo id in the window. */
export const LOGO_RETRIES_PER_ID = 10;
