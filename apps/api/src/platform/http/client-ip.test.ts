import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { addressForLimits, clientIp, UNKNOWN_IP } from "./index";

/** Reads the client IP the way a route does, with an optional socket address (node-server env). */
async function readIp(trustedProxyCount: number, forwardedFor?: string, socket?: string) {
  const app = new Hono();
  app.get("/ip", (c) => c.text(clientIp(c, trustedProxyCount)));
  const headers: Record<string, string> = forwardedFor ? { "x-forwarded-for": forwardedFor } : {};
  const env = socket ? { incoming: { socket: { remoteAddress: socket } } } : undefined;
  const res = await app.request("/ip", { headers }, env);
  return res.text();
}

describe("client IP (B42)", () => {
  it("given TRUSTED_PROXY_COUNT 1 and X-Forwarded-For: 6.6.6.6, 1.2.3.4, when the client IP is read, then it is 1.2.3.4", async () => {
    const forwardedFor = "6.6.6.6, 1.2.3.4";

    const ip = await readIp(1, forwardedFor);

    expect(ip).toBe("1.2.3.4");
  });

  it("given TRUSTED_PROXY_COUNT 2 and X-Forwarded-For: 6.6.6.6, 1.2.3.4, 10.0.0.1, when the client IP is read, then it is 1.2.3.4", async () => {
    const forwardedFor = "6.6.6.6, 1.2.3.4, 10.0.0.1";

    const ip = await readIp(2, forwardedFor);

    expect(ip).toBe("1.2.3.4");
  });

  it("given TRUSTED_PROXY_COUNT 2 and a header with one entry, or no header, when the client IP is read, then it is unknown, never the socket address", async () => {
    const socket = "9.9.9.9";

    const oneEntry = await readIp(2, "1.2.3.4", socket);
    const noHeader = await readIp(2, undefined, socket);

    expect(oneEntry).toBe(UNKNOWN_IP);
    expect(noHeader).toBe(UNKNOWN_IP);
  });

  it("given TRUSTED_PROXY_COUNT 0, when the client IP is read, then it is the socket address, else unknown", async () => {
    const forwardedFor = "6.6.6.6, 1.2.3.4";

    const withSocket = await readIp(0, forwardedFor, "9.9.9.9");
    const noSocket = await readIp(0, forwardedFor);

    expect(withSocket).toBe("9.9.9.9");
    expect(noSocket).toBe(UNKNOWN_IP);
  });

  it("given IPv6 client addresses, when they are keyed for limits, then all addresses of one /64 share one key and IPv4 or unknown stay as they are", () => {
    const keys = [
      "2001:db8:1:2::1",
      "2001:0db8:0001:0002:ffff:ffff:ffff:ffff",
      "2001:DB8:1:2:a::b%eth0",
    ].map(addressForLimits);

    expect(new Set(keys).size).toBe(1);
    expect(addressForLimits("2001:db8:1:3::1")).not.toBe(keys[0]);
    expect(addressForLimits("::1")).toBe("0:0:0:0::/64");
    expect(addressForLimits("::ffff:1.2.3.4")).toBe("1.2.3.4");
    expect(addressForLimits("1.2.3.4")).toBe("1.2.3.4");
    expect(addressForLimits(UNKNOWN_IP)).toBe(UNKNOWN_IP);
  });
});
