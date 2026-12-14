import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

/** One shared key for callers whose address can't be known. */
export const UNKNOWN_IP = "unknown";

/**
 * The caller's address, for limits only (B42). Each trusted proxy appends the peer it saw to
 * `X-Forwarded-For`, so with `trustedProxyCount` N (Cloud Run alone 1, behind a load balancer 2)
 * the client is the Nth entry from the end. Earlier entries come from the caller and can be
 * forged, so they are never read. Header missing or too short: "unknown", never the socket (it is
 * the proxy). N = 0 (local dev only): the socket address, else "unknown".
 */
export function clientIp(c: Context, trustedProxyCount: number): string {
  if (trustedProxyCount === 0) return socketAddress(c);
  const entries = c.req.header("x-forwarded-for")?.split(",") ?? [];
  const entry = entries.at(-trustedProxyCount)?.trim();
  return entries.length >= trustedProxyCount && entry ? entry : UNKNOWN_IP;
}

function socketAddress(c: Context): string {
  try {
    return getConnInfo(c).remote.address ?? UNKNOWN_IP;
  } catch {
    // No socket (tests call the app directly).
    return UNKNOWN_IP;
  }
}
