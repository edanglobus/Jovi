// Rate limits shared by every API instance (B178, spec 2026-12-15-1948-shared-rate-limits).
// One port, two stores: Postgres (all instances count together) and memory (tests, local with no
// DATABASE_URL). A fixed window starts at a key's first hit. No business rules here.
import { createHmac } from "node:crypto";
import type { Db, Query } from "./db";

export interface RateLimitCheck {
  /** Names the limit in logs and keeps counters apart: `[a-z_]`, at most 40. */
  name: string;
  /** Who is counted: a user id, an address. Never stored raw by the Postgres store. */
  key: string;
  limit: number;
  windowMs: number;
}

/** The first full check: its name and the ms until its window ends (for `Retry-After`). */
export interface RateLimitFull {
  name: string;
  waitMs: number;
}

export interface RateLimits {
  /**
   * 1 to 4 checks, all or nothing. Every check has room: counts one hit on each, answers null.
   * Else answers the first full check and counts nothing (a refused address spends no person's
   * tries).
   * With `query` it counts inside that transaction, on its connection: a rolled back action counts
   * nothing. Take last, as the counters stay locked until it ends. Memory ignores `query`.
   */
  take(checks: readonly RateLimitCheck[], query?: Query): Promise<RateLimitFull | null>;
}

/** Whole seconds to wait, rounded up, at least 1: the `Retry-After` value. */
export const retryAfterSeconds = (waitMs: number) => Math.max(1, Math.ceil(waitMs / 1000));

export interface Limiter {
  /** Counts one hit. False when the key already used its hits in this window. */
  hit(key: string): Promise<boolean>;
}

/** The one-check form the routes use. */
export function limiter(
  rateLimits: RateLimits,
  options: { name: string; limit: number; windowMs: number },
): Limiter {
  return {
    hit: async (key) => (await rateLimits.take([{ ...options, key }])) === null,
  };
}

// Each Places call costs budget (ADR 0019). The apps ask at most 4 times a second while an address is
// typed (B1023), so this leaves room for a few long ones in a minute.
const ADDRESS_CALLS_PER_MINUTE = 120;

/** One per-caller limit for every Places call: address suggest, resolve, the job place lookup
 * (B207) and the business place search (B295). One name, so they share one count. */
export const createAddressLimiter = (rateLimits: RateLimits) =>
  limiter(rateLimits, {
    name: "address_per_user",
    limit: ADDRESS_CALLS_PER_MINUTE,
    windowMs: 60_000,
  });

/** Counts in this process only. */
export function createMemoryRateLimits(options: { now?: () => number } = {}): RateLimits {
  const { now = Date.now } = options;
  const windows = new Map<string, { endsAt: number; hits: number }>();
  let nextSweep = 0;

  // At most once a minute, drop ended windows, so memory follows recent callers only.
  const sweep = (at: number) => {
    if (at < nextSweep) return;
    for (const [id, entry] of windows) if (entry.endsAt <= at) windows.delete(id);
    nextSweep = at + 60_000;
  };
  const idOf = (check: RateLimitCheck) => `${check.name}\u0000${check.key}`;
  const live = (check: RateLimitCheck, at: number) => {
    const entry = windows.get(idOf(check));
    return entry && entry.endsAt > at ? entry : undefined;
  };

  return {
    // Synchronous inside, so takes at once can't both pass a full key.
    take: async (checks) => {
      const at = now();
      sweep(at);
      const full = checks.find((check) => (live(check, at)?.hits ?? 0) >= check.limit);
      if (full) return { name: full.name, waitMs: (live(full, at)?.endsAt ?? at) - at };
      for (const check of checks) {
        const entry = live(check, at);
        if (entry) entry.hits += 1;
        else windows.set(idOf(check), { endsAt: at + check.windowMs, hits: 1 });
      }
      return null;
    },
  };
}

/**
 * Counts in `platform.rate_limit_counters`, one function call per take. Keys go only as
 * HMAC-SHA256 with LIMITS_HMAC_SECRET. The database clock decides windows (instance clocks
 * differ). A database error goes on to the caller: per-route limits fail closed.
 */
export function createPostgresRateLimits(deps: { db: Db; hmacSecret: string }): RateLimits {
  const hmac = (check: RateLimitCheck) =>
    createHmac("sha256", deps.hmacSecret)
      .update(`rate_limit:${check.name}:${check.key}`)
      .digest("hex");

  return {
    take: async (checks, inside) => {
      const count = (query: Query) =>
        query<{ full_at: number; wait_ms: number }>(
          `select * from platform.take_rate_limits_wait(
             $1::text[], $2::text[], $3::integer[], $4::integer[])`,
          [
            checks.map((check) => check.name),
            checks.map(hmac),
            checks.map((check) => check.limit),
            checks.map((check) => check.windowMs),
          ],
        );
      const [row] = await (inside ? count(inside) : deps.db.asSystem(count));
      const full = checks[(row?.full_at ?? 0) - 1];
      return full ? { name: full.name, waitMs: row?.wait_ms ?? 0 } : null;
    },
  };
}
