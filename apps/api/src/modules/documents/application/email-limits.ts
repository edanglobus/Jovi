// Every send and resend emails the customer, so both share these limits (B410).
import type { RateLimitCheck } from "../../../platform/rate-limit";

const EMAILS_PER_JOB = 5;
const EMAILS_PER_USER = 30;
const WINDOW_MS = 60 * 60 * 1000;

/** By job, not invoice: a new version has a new id but goes to the same inbox. */
export const invoiceEmailLimits = (userId: string, jobId: string): RateLimitCheck[] => [
  { name: "invoice_email_per_job", key: jobId, limit: EMAILS_PER_JOB, windowMs: WINDOW_MS },
  { name: "invoice_email_per_user", key: userId, limit: EMAILS_PER_USER, windowMs: WINDOW_MS },
];
