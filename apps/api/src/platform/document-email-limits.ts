// The limits of the emails that carry a document: each send and resend of an invoice (B410, B455),
// each send of an estimate (B517) or a receipt (B717). Same numbers, own counters.
import type { RateLimitCheck } from "./rate-limit";

const EMAILS_PER_JOB = 5;
/** Two jobs can be fixed and sent again in one hour. */
const EMAILS_PER_ADDRESS = 10;
const EMAILS_PER_USER = 30;
const WINDOW_MS = 60 * 60 * 1000;

interface DocumentEmail {
  userId: string;
  businessId: string;
  /** Not the document: a new version has a new id but goes to the same inbox. */
  jobId: string;
  /** The hash of the address, from `documents.invoice_inbox`, `jobs.estimate_inbox` or `messaging.ask_receipt`. Never log it. */
  inbox: string;
}

/** The address counts per business, so one business can't use up another's emails. */
export const documentEmailLimits = (
  document: "invoice" | "estimate" | "receipt",
  { userId, businessId, jobId, inbox }: DocumentEmail,
): RateLimitCheck[] => {
  const check = (per: string, key: string, limit: number): RateLimitCheck => ({
    name: `${document}_email_per_${per}`,
    key,
    limit,
    windowMs: WINDOW_MS,
  });
  return [
    check("job", jobId, EMAILS_PER_JOB),
    check("address", `${businessId}:${inbox}`, EMAILS_PER_ADDRESS),
    check("user", userId, EMAILS_PER_USER),
  ];
};
