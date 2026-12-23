// The daily cap on customer, invite and feedback emails (B467). Resend's free plan stops all our
// email after 100 a UTC day, login codes too, so these share a part of it and codes keep theirs.
// Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
import type { Logger } from "./logger";
import type { ErrorReporter } from "./monitoring";
import type { RateLimitCheck, RateLimitFull, RateLimits } from "./rate-limit";
import { TryLater } from "./try-later";

// Resend's 100 a day (free plan), split in three. Every environment is on it, so no env.
/** Login codes, for all addresses. Counted and capped by identity, never here. */
export const EMAIL_CODES_PER_DAY = 50;
/** Kept free: "your email was changed" notices and surprises. */
export const EMAIL_SPARE_PER_DAY = 10;
/** The emails this file counts, over all businesses. */
export const COUNTED_EMAILS_PER_DAY = 40;

/** Below the total, so one business can't use up everyone's day. */
const PER_BUSINESS = 30;
/** The last ones of a day are only for papers a customer waits for: receipts, invoices, estimates. */
const KEPT_FOR_PAPERS = 10;
/** 80% of the 30 where the first emails are held back. */
const NEAR = 24;

const DAY_MS = 24 * 60 * 60_000;
/** A held back email tries again this long after midnight, so clocks that differ a bit agree. */
const AFTER_MIDNIGHT_MS = 60_000;

export interface CountedEmail {
  kind:
    | "receipt"
    | "invoice"
    | "estimate"
    | "on_the_way"
    | "review_request"
    | "invite"
    | "feedback";
  businessId: string;
  /** The email's idempotency key: a retry with the same one counts once a day. */
  key: string;
}

/** What held an email back, and when it may try again. */
export interface HeldBack {
  name: "email_total" | "email_per_business";
  at: Date;
}

const isPaper = (kind: CountedEmail["kind"]) =>
  kind === "receipt" || kind === "invoice" || kind === "estimate";

export type EmailCap = ReturnType<typeof createEmailCap>;

export function createEmailCap(deps: {
  rateLimits: RateLimits;
  logger: Logger;
  errorReporter: ErrorReporter;
}) {
  const { rateLimits, logger, errorReporter } = deps;

  /**
   * One email on one UTC day, for a caller that counts in its own transaction (invites). It takes
   * `checks`, reads the answer with `heldBack`, and calls `tell` after the transaction.
   */
  const open = ({ kind, businessId }: Omit<CountedEmail, "key">) => {
    const now = Date.now();
    const midnight = (Math.floor(now / DAY_MS) + 1) * DAY_MS;
    const day = new Date(now).toISOString().slice(0, 10);
    const kept = isPaper(kind) ? 0 : KEPT_FOR_PAPERS;
    // The day is in the key: a window starts at its first hit, so it always outlives that day.
    const check = (name: string, limit: number, key = day): RateLimitCheck => ({
      name,
      key,
      limit,
      windowMs: DAY_MS,
    });
    const businessDay = `${day}:${businessId}`;

    const alert = (name: string, level: "warn" | "error", facts: Record<string, unknown>) => {
      logger[level](name, facts);
      errorReporter.capture(new Error(name), { alert: name, ...facts });
    };
    const hasRoom = async (one: RateLimitCheck) => (await rateLimits.take([one])) === null;
    const cap = COUNTED_EMAILS_PER_DAY;

    const tellCounted = async () => {
      // Its own count, as `take` does not answer how many there are.
      if (await hasRoom(check("email_near", NEAR - 1))) return;
      if (await hasRoom(check("email_near_told", 1)))
        alert("email_daily_cap_near", "warn", { counted: NEAR, cap });
    };
    const tellTotal = async () => {
      if (await hasRoom(check("email_full_told", 1)))
        alert("email_daily_cap_reached", "error", { kind, cap });
    };
    const tellBusiness = async () => {
      if (await hasRoom(check("email_business_told", 1, businessDay)))
        alert("email_business_cap_reached", "error", { businessId, kind, cap: PER_BUSINESS });
    };

    return {
      day,
      checks: [
        check("email_per_business", PER_BUSINESS - kept, businessDay),
        check("email_total", COUNTED_EMAILS_PER_DAY - kept),
      ],
      /** Null when another check of the same take was full. */
      heldBack: (full: RateLimitFull): HeldBack | null =>
        full.name === "email_total" || full.name === "email_per_business"
          ? { name: full.name, at: new Date(midnight + AFTER_MIDNIGHT_MS) }
          : null,
      msToMidnight: midnight - now,
      /** Alerts once a day each. Never throws: a failing alert must not stop an email. */
      tell: async (held: HeldBack | null): Promise<void> => {
        try {
          if (held === null) await tellCounted();
          else if (held.name === "email_total") await tellTotal();
          else await tellBusiness();
        } catch (error) {
          logger.warn("email cap alert failed", { error });
        }
      },
    };
  };

  /** Counts one email before its send. Null: send it. Throws on a database error: don't send. */
  const take = async (email: CountedEmail): Promise<HeldBack | null> => {
    const today = open(email);
    const once = {
      name: "email_once",
      key: `${today.day}:${email.key}`,
      limit: 1,
      windowMs: DAY_MS,
    };
    const full = await rateLimits.take([once, ...today.checks]);
    // Counted today already: this is a retry, and it goes out also when the day is full by now.
    if (full?.name === once.name) return null;
    const held = full && today.heldBack(full);
    await today.tell(held);
    return held;
  };

  return {
    open,
    take,
    /** For a listener or queue handler: over the cap, the email waits for the next UTC day. */
    takeOrWait: async (email: CountedEmail): Promise<void> => {
      const held = await take(email);
      if (held) throw new TryLater(held.at);
    },
  };
}
