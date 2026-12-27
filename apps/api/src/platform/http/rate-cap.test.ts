// Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits (acceptance "Broad cap").
// Through the whole app: the cap sits after auth on /v1/* and after the body limit on /auth/*.
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { createFakeDb } from "../db";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { createMemoryRateLimits, type RateLimits } from "../rate-limit";
import type { Caller } from "./index";

const USER_CAP = 3;
const IP_CAP = 5;
const MINUTE = 60_000;
const ADDRESS = "198.51.100.7";
const OTHER_ADDRESS = "198.51.100.8";

/** Any token "u<n>" is a signed-in person with no business. */
const verifyToken = async (token: string): Promise<Caller> => {
  if (!token.startsWith("u")) throw new Error("unknown test token");
  return { userId: `user-${token}`, businesses: {} };
};

function setup(options: { rateLimits?: RateLimits } = {}) {
  let now = Date.parse("2026-12-15T20:00:00Z");
  const lines: string[] = [];
  const db = createFakeDb((text) =>
    text.includes("notifications_page") ? [{ answer: { outcome: "ok", notifications: [] } }] : [],
  );
  const app = createApp({
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
    rateLimits: options.rateLimits ?? createMemoryRateLimits({ now: () => now }),
    rateLimitUserPerMinute: USER_CAP,
    rateLimitIpPerMinute: IP_CAP,
  });
  /** GET /v1/notifications as `token`, from `ip` (none: no X-Forwarded-For, so `unknown`). */
  const call = (token: string | null, ip: string | null = ADDRESS) =>
    app.request("/v1/notifications", {
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(ip ? { "x-forwarded-for": ip } : {}),
      },
    });
  /** A public /auth route; with no x-jovi-web header its handler answers 403 before any work. */
  const callAuth = (ip: string = ADDRESS) =>
    app.request("/auth/web-session/refresh", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: "{}",
    });
  const advance = (ms: number) => {
    now += ms;
  };
  return { app, db, lines, call, callAuth, advance };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("broad cap on /v1", () => {
  it("given a signed-in user who used RATE_LIMIT_USER_PER_MINUTE calls in a minute, when they call any /v1 route, then 429 rate_limited and the handler does not run; after the minute it works", async () => {
    const { app, db, call, advance } = setup();
    for (let n = 0; n < USER_CAP; n++) expect((await call("u1")).status).toBe(200);
    const callsBefore = db.calls.length;

    const refused = await call("u1");
    const otherRoute = await app.request("/v1/history/months", {
      headers: { authorization: "Bearer u1", "x-forwarded-for": ADDRESS },
    });

    expect(refused.status).toBe(429);
    expect((await errorOf(refused)).code).toBe("rate_limited");
    expect(otherRoute.status).toBe(429);
    expect(db.calls).toHaveLength(callsBefore);

    advance(MINUTE);

    expect((await call("u1")).status).toBe(200);
  });

  it("given one user refused, when another user calls from another address, then it works", async () => {
    const { call } = setup();
    for (let n = 0; n <= USER_CAP; n++) await call("u1");
    expect((await call("u1")).status).toBe(429);

    const other = await call("u2", OTHER_ADDRESS);

    expect(other.status).toBe(200);
  });

  it("given RATE_LIMIT_IP_PER_MINUTE calls from one address by different users, when another user calls from it, then 429 rate_limited; from another address it works", async () => {
    const { call } = setup();
    for (let n = 0; n < IP_CAP; n++) expect((await call(`u${100 + n}`)).status).toBe(200);

    const fromSame = await call("u200");
    const fromOther = await call("u200", OTHER_ADDRESS);

    expect(fromSame.status).toBe(429);
    expect((await errorOf(fromSame)).code).toBe("rate_limited");
    expect(fromOther.status).toBe(200);
  });

  it("given a refused address, when a user calls from it, then the user's own hits are not spent", async () => {
    const { call } = setup();
    for (let n = 0; n < IP_CAP; n++) await call(`u${100 + n}`);
    for (let n = 0; n < 5; n++) expect((await call("u300")).status).toBe(429);

    const fromFree = [];
    for (let n = 0; n < USER_CAP; n++) fromFree.push((await call("u300", OTHER_ADDRESS)).status);

    expect(fromFree).toEqual(Array(USER_CAP).fill(200));
  });

  it("given an address that is unknown, when many users call, then none is refused by address but each user is still capped", async () => {
    const { call } = setup();

    const many = [];
    for (let n = 0; n < IP_CAP * 2; n++) many.push((await call(`u${400 + n}`, null)).status);
    for (let n = 1; n < USER_CAP; n++) await call("u400", null);
    const overCap = await call("u400", null);

    expect(many).toEqual(Array(IP_CAP * 2).fill(200));
    expect(overCap.status).toBe(429);
    expect((await errorOf(overCap)).code).toBe("rate_limited");
  });

  it("given a call with no token, when it reaches /v1, then 401 and no hit is counted", async () => {
    const { call } = setup();
    for (let n = 0; n < IP_CAP * 2; n++) expect((await call(null)).status).toBe(401);

    const signedIn = await call("u1");

    expect(signedIn.status).toBe(200);
  });

  it("given a refused call, when it is logged, then the log has the limit name and no address or token", async () => {
    const { call, lines } = setup();
    for (let n = 0; n < USER_CAP; n++) await call("u1");
    lines.length = 0;

    const refused = await call("u1");

    expect(refused.status).toBe(429);
    const logged = lines.join("\n");
    expect(logged).toContain("api_per_user");
    expect(logged).not.toContain(ADDRESS);
    expect(logged).not.toMatch(/Bearer|"u1"/);
  });

  it("given the store throws, when a /v1 route is called, then the broad cap lets it through and logs warn rate_cap_unavailable", async () => {
    const broken: RateLimits = {
      take: async () => {
        throw new Error("connection refused");
      },
    };
    const { call, lines } = setup({ rateLimits: broken });

    const response = await call("u1");

    expect(response.status).toBe(200);
    const warned = lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => JSON.stringify(line).includes("rate_cap_unavailable"));
    expect(warned).toHaveLength(1);
    expect(JSON.stringify(warned[0])).toMatch(/"(severity|level)":"(WARNING|warn)"/i);
  });
});

// Spec: agent-os/specs/2026-12-19-0135-receipt-email (acceptance "Receipt page", rate cap).
describe("broad cap on the public pages /r and /email", () => {
  it.each([["/r/not-a-real-token"], ["/email/unsubscribe/not-a-real-token"]])(
    "given RATE_LIMIT_IP_PER_MINUTE opens of %s from one address, when one more comes, then 429 rate_limited; from another address it is not capped",
    async (path) => {
      const { app } = setup();
      const open = (ip: string = ADDRESS) =>
        app.request(path, { headers: { "x-forwarded-for": ip } });
      for (let n = 0; n < IP_CAP; n++) expect((await open()).status).not.toBe(429);

      const oneMore = await open();

      expect(oneMore.status).toBe(429);
      expect((await errorOf(oneMore)).code).toBe("rate_limited");
      expect((await open(OTHER_ADDRESS)).status).not.toBe(429);
    },
  );
});

// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page (B333)
describe("broad cap on the estimate page /e", () => {
  it.each(["GET", "POST"])(
    "Given one address over the public page cap, when it opens `/e/{token}` (%s), then it answers 429",
    async (method) => {
      const { app } = setup();
      const open = (ip: string = ADDRESS) =>
        app.request("/e/not-a-real-token", { method, headers: { "x-forwarded-for": ip } });
      for (let n = 0; n < IP_CAP; n++) expect((await open()).status).not.toBe(429);

      const oneMore = await open();

      expect(oneMore.status).toBe(429);
      expect((await errorOf(oneMore)).code).toBe("rate_limited");
      expect((await open(OTHER_ADDRESS)).status).not.toBe(429);
    },
  );
});

// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md
describe("broad cap on the page of a job's link /j", () => {
  it.each([
    ["GET", "/j/not-a-real-token"],
    ["POST", "/j/not-a-real-token/accept"],
    ["POST", "/j/not-a-real-token/decline"],
    ["POST", "/j/not-a-real-token/ask"],
    ["POST", "/j/not-a-real-token/withdraw"],
  ])(
    "Given one address over the public page cap, when it opens or posts to `/j/` (%s %s), then 429",
    async (method, path) => {
      const { app } = setup();
      const open = (ip: string = ADDRESS) =>
        app.request(path, { method, headers: { "x-forwarded-for": ip } });
      for (let n = 0; n < IP_CAP; n++) expect((await open()).status).not.toBe(429);

      const oneMore = await open();

      expect(oneMore.status).toBe(429);
      expect((await errorOf(oneMore)).code).toBe("rate_limited");
      expect((await open(OTHER_ADDRESS)).status).not.toBe(429);
    },
  );
});

describe("broad cap on /auth and /health", () => {
  it("given RATE_LIMIT_IP_PER_MINUTE calls to /auth/* routes from one address, when one more comes, then 429 rate_limited", async () => {
    const { callAuth } = setup();
    for (let n = 0; n < IP_CAP; n++) expect((await callAuth()).status).not.toBe(429);

    const oneMore = await callAuth();

    expect(oneMore.status).toBe(429);
    expect((await errorOf(oneMore)).code).toBe("rate_limited");
    expect((await callAuth(OTHER_ADDRESS)).status).not.toBe(429);
  });

  it("given many calls, when /health is called, then it is never capped", async () => {
    const { app } = setup();

    const statuses = [];
    for (let n = 0; n < IP_CAP * 3; n++) {
      const response = await app.request("/health", { headers: { "x-forwarded-for": ADDRESS } });
      statuses.push(response.status);
    }

    expect(statuses).toEqual(Array(IP_CAP * 3).fill(200));
  });
});
