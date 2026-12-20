import type { MiddlewareHandler } from "hono";
import { rateLimited } from "../errors";
import type { RateLimitCheck, RateLimitFull, RateLimits } from "../rate-limit";
import { addressForLimits, clientIp, UNKNOWN_IP } from "./client-ip";
import type { AppEnv } from "./context";

const MINUTE_MS = 60_000;

export interface RateCapOptions {
  rateLimits: RateLimits;
  userPerMinute: number;
  ipPerMinute: number;
  trustedProxyCount: number;
}

/**
 * The broad cap on every /v1 call (after auth), /auth call and public page (/email, /r) (B178,
 * B126): per client address, and per signed-in user when there is one. Address first, so a
 * refused address spends no user hits. An unknown address is not checked: many callers would
 * share one key (B52). Fails open when the store errors: the route's own work then meets the
 * same database.
 */
export function rateCap(options: RateCapOptions): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const checks: RateLimitCheck[] = [];
    const address = addressForLimits(clientIp(c, options.trustedProxyCount));
    if (address !== UNKNOWN_IP)
      checks.push({
        name: "api_per_ip",
        key: address,
        limit: options.ipPerMinute,
        windowMs: MINUTE_MS,
      });
    const caller = c.get("caller");
    if (caller)
      checks.push({
        name: "api_per_user",
        key: caller.userId,
        limit: options.userPerMinute,
        windowMs: MINUTE_MS,
      });

    let full: RateLimitFull | null = null;
    if (checks.length > 0) {
      try {
        full = await options.rateLimits.take(checks);
      } catch (error) {
        c.get("logger").warn("rate_cap_unavailable", { error });
      }
    }
    if (full) throw rateLimited(full.name);
    await next();
  };
}
