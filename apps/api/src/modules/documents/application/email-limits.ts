// Every send and resend emails the customer, so both share these limits (B410, B455).
import type { RateLimitCheck } from "../../../platform/rate-limit";

const EMAILS_PER_JOB = 5;
/** Two jobs can be fixed and resent in one hour. */
const EMAILS_PER_ADDRESS = 10;
const EMAILS_PER_USER = 30;
const WINDOW_MS = 60 * 60 * 1000;

interface InvoiceEmail {
  userId: string;
  businessId: string;
  /** Not the invoice: a new version has a new id but goes to the same inbox. */
  jobId: string;
  /** The hash of the address, from `documents.invoice_inbox`. Never log it. */
  inbox: string;
}

/** The address counts per business, so one business can't use up another's emails. */
export const invoiceEmailLimits = (email: InvoiceEmail): RateLimitCheck[] => [
  { name: "invoice_email_per_job", key: email.jobId, limit: EMAILS_PER_JOB, windowMs: WINDOW_MS },
  {
    name: "invoice_email_per_address",
    key: `${email.businessId}:${email.inbox}`,
    limit: EMAILS_PER_ADDRESS,
    windowMs: WINDOW_MS,
  },
  {
    name: "invoice_email_per_user",
    key: email.userId,
    limit: EMAILS_PER_USER,
    windowMs: WINDOW_MS,
  },
];
