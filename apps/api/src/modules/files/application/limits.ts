// Upload limits (B202, spec 2026-12-15-1600-upload-limits). Technical defaults, one line each to
// change. The API sends the pending caps to files.start_upload; the start rate is in memory.

/** Starts one person may make in one window (every call counts, the same id again too). */
export const ATTACHMENT_STARTS_PER_USER = 60;
export const ATTACHMENT_START_WINDOW_MS = 15 * 60 * 1000;
/** Pending (started, not finished) files of one person on one job. */
export const MAX_PENDING_PER_JOB = 20;
/** Pending files of one person in one business, all jobs. */
export const MAX_PENDING_PER_USER = 50;
/** Only pending files started in the last this many hours count. */
export const PENDING_COUNT_HOURS = 24;
