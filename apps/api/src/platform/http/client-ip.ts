import { isIPv6 } from "node:net";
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

/**
 * The key a limit counts an address under. One IPv6 customer usually gets a whole /64, so all its
 * addresses share one key (else a caller could rotate addresses for fresh limits). IPv4, an
 * IPv4-mapped IPv6 address and "unknown" are keyed as the plain address.
 */
export function addressForLimits(ip: string): string {
  const address = ip.split("%")[0] ?? ip;
  if (!isIPv6(address)) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped?.[1]) return mapped[1];
  const [head = "", tail] = address.split("::");
  const groups = (part: string) => (part ? part.split(":") : []);
  // A dotted IPv4 tail fills two groups.
  const width = (list: string[]) => list.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
  const left = groups(head);
  const right = tail === undefined ? [] : groups(tail);
  const zeros = Array<string>(8 - width(left) - width(right)).fill("0");
  const all = tail === undefined ? left : [...left, ...zeros, ...right];
  return `${all
    .slice(0, 4)
    .map((g) => Number.parseInt(g, 16).toString(16))
    .join(":")}::/64`;
}
