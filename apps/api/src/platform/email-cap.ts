// The daily cap on customer, invite and feedback emails (B467). Resend's free plan stops all our
// email after 100 a UTC day, login codes too, so these share a part of it and codes keep theirs.
// One count per owner, so several businesses of one person share it, and Resend's own "quota used
// up" waits for the next day like our cap (B526).
// Specs: agent-os/specs/2026-12-23-1045-daily-email-cap, 2026-12-24-0430-email-cap-fair
import type { Db } from "./db";
import { emailFailReason } from "./email-failure";
import type { Logger } from "./logger";
import type { ErrorReporter } from "./monitoring";
import type { RateLimitCheck, RateLimitFull, RateLimits } from "./rate-limit";
import { TryLater } from "./try-later";

// Resend's 100 a day (free plan), split in three. Every environment is on it, so no env.
/** Login codes, for all addresses. Counted and capped by identity, never here. */
export const EMAIL_CODES_PER_DAY = 50;
/** Kept free for "your email was changed" notices, which count but are never held back, and surprises. */
export const EMAIL_SPARE_PER_DAY = 10;
/** The emails this file counts, over all businesses. */
export const COUNTED_EMAILS_PER_DAY = 40;

/** Below the total, so one owner can't use up everyone's day, with however many businesses. */
const PER_OWNER = 30;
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
  name: "email_total" | "email_per_owner";
  at: Date;
}

const isPaper = (kind: CountedEmail["kind"]) =>
  kind === "receipt" || kind === "invoice" || kind === "estimate";

/** Reads who owns a business (platform.email_cap_owner), or the business itself when nobody does. */
export const emailCapOwner =
  (db: Pick<Db, "asSystem">) =>
  (businessId: string): Promise<string> =>
    db.asSystem(async (query) => {
      const [row] = await query<{ owner: string }>("select platform.email_cap_owner($1) as owner", [
        businessId,
      ]);
      return row?.owner ?? businessId;
    });

/** A notice that can't wait, as `countNotice` counts it and its alert names it. */
export type NoticeKind = "email_changed" | "paid_feature_full" | "admin_change";

export type EmailCap = ReturnType<typeof createEmailCap>;

/** The day that is now, in UTC, and one counter of it. */
function today() {
  const now = Date.now();
  const midnight = (Math.floor(now / DAY_MS) + 1) * DAY_MS;
  const day = new Date(now).toISOString().slice(0, 10);
  // The day is in the key: a window starts at its first hit, so it always outlives that day.
  const check = (name: string, limit: number, of?: string): RateLimitCheck => ({
    name,
    key: of === undefined ? day : `${day}:${of}`,
    limit,
    windowMs: DAY_MS,
  });
  return { check, msToMidnight: midnight - now, tomorrow: new Date(midnight + AFTER_MIDNIGHT_MS) };
}
type Today = ReturnType<typeof today>;

/** When a held back email tries again: just after the next midnight UTC. */
export const nextEmailDay = (): Date => today().tomorrow;

export function createEmailCap(deps: {
  rateLimits: RateLimits;
  logger: Logger;
  errorReporter: ErrorReporter;
  /** Whose count a business's emails are on. Only hashed into a key. Not set: its own. */
  ownerOf?: ((businessId: string) => Promise<string>) | undefined;
}) {
  const { rateLimits, logger, errorReporter } = deps;
  const ownerOf = deps.ownerOf ?? (async (businessId: string) => businessId);

  const alert = (name: string, level: "warn" | "error", facts: Record<string, unknown>) => {
    logger[level](name, facts);
    errorReporter.capture(new Error(name), { alert: name, ...facts });
  };
  const hasRoom = async (one: RateLimitCheck) => (await rateLimits.take([one])) === null;
  /** Never throws: a failing alert must not stop an email. */
  const safely = async (tell: () => Promise<void>) => {
    try {
      await tell();
    } catch (error) {
      logger.warn("email cap alert failed", { error });
    }
  };

  const tellCounted = async ({ check }: Today) => {
    // Its own count, as `take` does not answer how many there are.
    if (await hasRoom(check("email_near", NEAR - 1))) return;
    if (await hasRoom(check("email_near_told", 1)))
      alert("email_daily_cap_near", "warn", { counted: NEAR, cap: COUNTED_EMAILS_PER_DAY });
  };
  const tellTotal = async ({ check }: Today, kind: CountedEmail["kind"] | NoticeKind) => {
    if (await hasRoom(check("email_full_told", 1)))
      alert("email_daily_cap_reached", "error", { kind, cap: COUNTED_EMAILS_PER_DAY });
  };

  /**
   * One email on one UTC day, for a caller that counts in its own transaction (invites). Call it
   * before that transaction, as it reads the owner. The caller takes `checks`, reads the answer
   * with `heldBack`, and calls `tell` after the transaction.
   */
  const open = async ({ kind, businessId }: Omit<CountedEmail, "key">) => {
    const owner = await ownerOf(businessId);
    const now = today();
    const { check } = now;
    const kept = isPaper(kind) ? 0 : KEPT_FOR_PAPERS;

    const tellOwner = async () => {
      if (await hasRoom(check("email_owner_told", 1, owner)))
        alert("email_business_cap_reached", "error", { businessId, kind, cap: PER_OWNER });
    };
    const tellPaperWaits = async (byTotal: boolean) => {
      if (await hasRoom(check("email_receipts_told", 1)))
        alert("email_receipts_cap_reached", "error", {
          kind,
          heldBy: byTotal ? "total" : "owner",
          cap: byTotal ? COUNTED_EMAILS_PER_DAY : PER_OWNER,
        });
    };

    return {
      once: (key: string) => check("email_once", 1, key),
      checks: [
        check("email_per_owner", PER_OWNER - kept, owner),
        check("email_total", COUNTED_EMAILS_PER_DAY - kept),
      ],
      /** Null when another check of the same take was full. */
      heldBack: (full: RateLimitFull): HeldBack | null =>
        full.name === "email_total" || full.name === "email_per_owner"
          ? { name: full.name, at: now.tomorrow }
          : null,
      msToMidnight: now.msToMidnight,
      /** Alerts once a day each. Never throws. */
      tell: (held: HeldBack | null): Promise<void> =>
        safely(async () => {
          if (held === null) return tellCounted(now);
          const byTotal = held.name === "email_total";
          await (byTotal ? tellTotal(now, kind) : tellOwner());
          if (isPaper(kind)) await tellPaperWaits(byTotal);
        }),
    };
  };

  /** Counts one email before its send. Null: send it. Throws on a database error: don't send. */
  const take = async (email: CountedEmail): Promise<HeldBack | null> => {
    const opened = await open(email);
    const once = opened.once(email.key);
    const full = await rateLimits.take([once, ...opened.checks]);
    // Counted today already: this is a retry, and it goes out also when the day is full by now.
    if (full?.name === once.name) return null;
    const held = full && opened.heldBack(full);
    await opened.tell(held);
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
    /**
     * Counts a notice that can't wait, up to the total and the spare. Never throws and never holds
     * it back: "your email was changed" warns a person whose account may be stolen, and "paid
     * feature paused today" (B679) is no use tomorrow. A change on the admin page (B681) has its
     * own number a day, checked before the send. With `key`, the email's idempotency key, a retry
     * counts once a day.
     */
    countNotice: async (kind: NoticeKind, key?: string): Promise<void> => {
      const now = today();
      const limit = COUNTED_EMAILS_PER_DAY + EMAIL_SPARE_PER_DAY;
      try {
        const total = now.check("email_total", limit);
        const once = key === undefined ? [] : [now.check("email_once", 1, key)];
        const full = await rateLimits.take([...once, total]);
        if (full?.name === "email_once") return;
        await safely(() => (full ? tellTotal(now, kind) : tellCounted(now)));
      } catch (error) {
        logger.warn("email notice not counted", { kind, error });
      }
    },
    /** A caller's own number a day is full: one warning a UTC day. Never throws. Facts are ids only. */
    tellFull: (name: string, facts: Record<string, string>): Promise<void> =>
      safely(async () => {
        if (await hasRoom(today().check(`${name}_told`, 1))) alert(name, "warn", facts);
      }),
    /**
     * The email port for listeners and queue handlers: when the provider's own quota is used up,
     * the email waits for the next UTC day. Every other failure comes out as it is.
     */
    waitOnQuota: <Message, Result>(email: { send(message: Message): Promise<Result> }) => ({
      send: async (message: Message): Promise<Result> => {
        try {
          return await email.send(message);
        } catch (error) {
          if (emailFailReason(error) !== "quota") throw error;
          const now = today();
          await safely(async () => {
            if (await hasRoom(now.check("email_quota_told", 1)))
              alert("email_provider_quota_reached", "error", {});
          });
          throw new TryLater(now.tomorrow);
        }
      },
    }),
  };
}
