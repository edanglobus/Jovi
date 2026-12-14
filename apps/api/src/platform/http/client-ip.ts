import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

/**
 * The caller's address, for limits only. Cloud Run's front end appends the real peer as the LAST
 * `X-Forwarded-For` entry; earlier entries come from the caller and can be forged, so they are
 * never read. Without the header, the socket address; without that, "unknown" (one shared key).
 * If a load balancer is put in front, skip its hop here (B42 owns "real client IP").
 */
export const UNKNOWN_IP = "unknown";

export function clientIp(c: Context): string {
  const last = c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (last) return last;
  try {
    return getConnInfo(c).remote.address ?? UNKNOWN_IP;
  } catch {
    // No socket (tests call the app directly).
    return UNKNOWN_IP;
  }
}
