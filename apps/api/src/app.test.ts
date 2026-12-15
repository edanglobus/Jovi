import { type ApiError, apiRoutes, MAX_BODY_BYTES, pageRoutes } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";
import type { SessionMinter } from "./integrations/auth-session";
import { createFakeMapsProvider } from "./integrations/maps";
import { createFakePushSender } from "./integrations/push";
import { createFakeSmsProvider } from "./integrations/sms";
import { createFakeFileStorage } from "./integrations/storage";
import { createMemorySmsCodeStore } from "./modules/identity";
import { createFakeDb } from "./platform/db";
import { type Caller, rejectAllTokens, toHonoPath } from "./platform/http";
import { createLogger } from "./platform/logger";
import { createFakeErrorReporter } from "./platform/monitoring";
import { VendorCallInTransaction } from "./platform/outside-transaction";

const app = createApp({
  logger: createLogger("fatal"),
  errorReporter: createFakeErrorReporter(),
  verifyToken: rejectAllTokens,
});

describe("GET /health", () => {
  it("returns ok", async () => {
    const response = await app.request("/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("unknown route", () => {
  it("returns the standard not_found error with a request id", async () => {
    const response = await app.request("/nope");
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("not_found");
    expect(body.error.requestId).toBe(response.headers.get("x-request-id"));
  });
});

describe("/v1 routes", () => {
  it("Given a too-large body with no sign-in token, when it arrives, then it gets 413 before the token is checked", async () => {
    const big = "a".repeat(MAX_BODY_BYTES + 1);
    const sized = await app.request("/v1/jobs", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": String(big.length) },
      body: big,
    });
    // No Content-Length: Node sends a string body like this as a stream.
    const streamed = await app.request("/v1/jobs", { method: "POST", body: big });

    for (const response of [sized, streamed]) {
      expect(response.status).toBe(413);
      expect(((await response.json()) as ApiError).error.code).toBe("body_too_large");
    }
  });

  it("Given a /v1 request without a token, when it arrives, then it gets 401 not_signed_in (any /v1 path)", async () => {
    const response = await app.request("/v1/anything");
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(401);
    expect(body.error.code).toBe("not_signed_in");
  });
});

describe("drift (CI)", () => {
  // B125: pages (HTML, outside /v1) are served too. Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
  it("Given the API app, when its routes are listed, then they are exactly the contract routes plus the page routes", () => {
    const withDocs = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
      docs: true,
    });
    // Middleware shows up as method ALL; only real routes count. Docs routes are not the API.
    const served = new Set(
      withDocs.routes
        .filter((route) => route.method !== "ALL")
        .map((route) => `${route.method} ${route.path}`)
        .filter((route) => !["GET /docs", "GET /openapi.json"].includes(route)),
    );
    const contract = [...apiRoutes, ...pageRoutes].map(
      (route) => `${route.method.toUpperCase()} ${toHonoPath(route.path)}`,
    );

    expect([...served].sort()).toEqual([...contract].sort());
  });
});

// B175: every vendor port createApp uses refuses a call inside a transaction.
// Spec: agent-os/specs/2026-12-15-1630-db-connections
describe("vendor ports outside transactions (B175)", () => {
  const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
  const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
  const PHOTO = "0193b6a0-7c00-7000-8000-0000000000f1";
  const NOTE = "0193b6a0-7c00-7000-8000-0000000000f2";
  const SESSION_TOKEN = "0193b6a0-7c00-7000-8000-0000000000aa";

  /** A session minter that only keeps which method was called. */
  function recordingMinter() {
    const calls: string[] = [];
    const minter: SessionMinter = {
      ensurePhoneUser: async () => {
        calls.push("ensurePhoneUser");
        return null;
      },
      mint: async () => {
        calls.push("mint");
        throw new Error("not in this test");
      },
      refresh: async () => {
        calls.push("refresh");
        return "ended";
      },
      logOut: async () => {
        calls.push("logOut");
      },
    };
    return { minter, calls };
  }

  function setup() {
    const db = createFakeDb((text) => {
      if (text.includes("check_job_create")) return [{ check_job_create: null }];
      if (text.includes("files.start_upload"))
        return [
          {
            answer: {
              outcome: "started",
              bucket: "job-media",
              path: `${BUSINESS}/${JOB}/${PHOTO}`,
            },
          },
        ];
      if (text.includes("claim_events"))
        return [
          {
            id: "0193b6a0-7c00-7000-8000-0000000000e1",
            business_id: BUSINESS,
            name: "NotificationSaved",
            payload: { notificationId: NOTE, userId: OLIVE, jobId: JOB, category: "job_not_taken" },
            occurred_at: "2026-12-15T16:30:00.000Z",
            attempts: 0,
          },
        ];
      return [];
    });
    const sms = createFakeSmsProvider();
    const push = createFakePushSender();
    const maps = createFakeMapsProvider();
    const storage = createFakeFileStorage();
    const sessions = recordingMinter();
    const caller: Caller & { accessToken: string } = {
      userId: OLIVE,
      businesses: { [BUSINESS]: ["job.create", "job.view_all", "job.update_status"] },
      accessToken: "olive-token",
    };
    const reporter = createFakeErrorReporter();
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: reporter,
      verifyToken: async () => caller,
      db,
      sms,
      push,
      maps,
      storage,
      sessionMinter: sessions.minter,
      smsCodes: createMemorySmsCodeStore(),
      trustedProxyCount: 1,
      limitsHmacSecret: "test-limits-hmac-secret-0123456789abcdef",
    });
    // A new address each try, so no limit by address answers before the vendor.
    let tries = 0;
    const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
      app.request(path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": `10.0.0.${++tries}`,
          authorization: "Bearer olive-token",
          ...headers,
        },
        body: JSON.stringify(body),
      });
    // Each port, the call that reaches it through the app, and how many vendor calls it made.
    const ports = [
      {
        name: "sms",
        // A new phone each try, so sms_resend can't refuse before the vendor.
        use: () => post("/auth/sms-codes", { phone: `+1512555017${++tries}` }),
        made: () => sms.sent.length,
      },
      {
        name: "push",
        use: () => app.outbox.deliverDue(),
        made: () => push.sent.length,
      },
      {
        name: "maps",
        use: () =>
          post("/v1/addresses/suggest", {
            businessId: BUSINESS,
            text: "412 7th",
            sessionToken: SESSION_TOKEN,
          }),
        made: () => maps.calls.length,
      },
      {
        name: "storage",
        use: () =>
          post("/v1/attachments", {
            id: PHOTO,
            businessId: BUSINESS,
            jobId: JOB,
            kind: "photo",
            mimeType: "image/jpeg",
            sizeBytes: 400_000,
            sha256: "a".repeat(64),
          }),
        made: () => storage.calls.length,
      },
      {
        name: "session minter",
        use: () =>
          app.request("/auth/web-session/refresh", {
            method: "POST",
            headers: {
              "x-forwarded-for": `10.0.0.${++tries}`,
              "x-jovi-web": "1",
              cookie: "__Host-jovi_web_session=old-refresh-token",
            },
          }),
        made: () => sessions.calls.length,
      },
    ];
    return { ports, reporter };
  }

  it("Given createApp built with fake vendors, when each of push, SMS, maps, storage and the session minter is reached outside and then inside a transaction, then outside it calls the vendor and inside it fails with VendorCallInTransaction naming that port", async () => {
    const outer = createFakeDb(() => []);
    const insideATransaction = <T>(work: () => Promise<T>) => outer.asSystem(work);
    const { ports, reporter } = setup();

    const results = [];
    for (const port of ports) {
      const before = port.made();
      await port.use();
      const outside = port.made() - before;
      const reported = reporter.captured.length;
      // Routes answer errors with a response and the outbox retries, so the error is read from
      // what was reported, not from a throw.
      const thrown = await insideATransaction(async () => port.use()).then(
        () => undefined,
        (error: unknown) => error,
      );
      const inside = port.made() - before - outside;
      const errors = [thrown, ...reporter.captured.slice(reported).map((entry) => entry.error)];
      const refused = errors.filter(
        (error) =>
          error instanceof VendorCallInTransaction && error.message.startsWith(`${port.name}.`),
      );
      results.push({ port: port.name, outside, inside, refused: refused.length > 0 });
    }

    // Outside, each vendor is reached (so the call is right); inside, the wrapper refuses it.
    expect(results).toEqual([
      { port: "sms", outside: 1, inside: 0, refused: true },
      { port: "push", outside: 1, inside: 0, refused: true },
      { port: "maps", outside: 1, inside: 0, refused: true },
      { port: "storage", outside: 1, inside: 0, refused: true },
      { port: "session minter", outside: 1, inside: 0, refused: true },
    ]);
  });
});
