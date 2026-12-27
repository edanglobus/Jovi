import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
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
import { errorTextWithoutId } from "./platform/testing";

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
      ensureEmailUser: async () => {
        calls.push("ensureEmailUser");
        throw new Error("not in this test");
      },
      mint: async () => {
        calls.push("mint");
        throw new Error("not in this test");
      },
      removeUser: async () => {
        calls.push("removeUser");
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
      if (text.includes("billing.take")) return [{ answer: { outcome: "taken" } }];
      if (text.includes("files.start_upload"))
        return [
          {
            answer: {
              outcome: "started",
              bucket: "job-media",
              path: `${BUSINESS}/${JOB}/${PHOTO}`,
              tech_id: null,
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
              cookie: `__Host-jovi_web_session.${JOB}=${Date.now() + 86_400_000}.${OLIVE}.old-refresh-token`,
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

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179): gzip and /auth answers.
describe("cheap reads in the app (B179)", () => {
  const OLIVE_ID = "0193b6a0-7c00-7000-8000-0000000000a0";
  const BIZ = "0193b6a0-7c00-7000-8000-00000000000a";
  const jobType = (n: number) => ({
    id: `0193b6a0-7c00-7000-8000-0000000000${String(n).padStart(2, "0")}`,
    key: `type_${n}`,
    name: `Job type number ${n}`,
    icon: "car",
    duration_minutes: 30,
    price_min_cents: 9500,
    price_max_cents: 18500,
    fields: [{ key: "vehicle_make", label: "Vehicle make", type: "text", required: true }],
  });

  function setupGzip(count: number) {
    const db = createFakeDb(() => [
      { answer: Array.from({ length: count }, (_, i) => jobType(i + 10)) },
    ]);
    const gzipApp = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => ({ userId: OLIVE_ID, businesses: { [BIZ]: ["job.create"] } }),
      db,
      smsCodes: createMemorySmsCodeStore(),
    });
    const read = (headers: Record<string, string> = {}) =>
      gzipApp.request(`/v1/job-types?businessId=${BIZ}`, {
        headers: { authorization: "Bearer t", ...headers },
      });
    return { read, gzipApp };
  }

  it("Given `Accept-Encoding: gzip` and a JSON answer of 1 KiB or more, when it is sent, then it has `Content-Encoding: gzip` and unzips to the same JSON", async () => {
    const { read } = setupGzip(12);
    const plain = await (await read()).text();

    const zipped = await read({ "accept-encoding": "gzip" });
    const bytes = Buffer.from(await zipped.arrayBuffer());

    expect(plain.length).toBeGreaterThanOrEqual(1024);
    expect(zipped.headers.get("content-encoding")).toBe("gzip");
    expect(gunzipSync(bytes).toString("utf8")).toBe(plain);
  });

  it("Given no `Accept-Encoding`, when a JSON answer is sent, then it is not compressed", async () => {
    const { read } = setupGzip(12);

    const res = await read();

    expect(res.headers.get("content-encoding")).toBeNull();
    expect((await res.text()).length).toBeGreaterThanOrEqual(1024);
  });

  it("Given a JSON answer under 1 KiB, when it is sent, then it is not compressed", async () => {
    const { read } = setupGzip(1);

    const res = await read({ "accept-encoding": "gzip" });
    const text = await res.text();

    expect(text.length).toBeLessThan(1024);
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(res.headers.get("etag")).toMatch(/^W\//);
  });

  it("Given a gzipped read of job types, when the caller sends its `ETag` back, then the answer is 304 (the ETag does not depend on gzip)", async () => {
    const { read } = setupGzip(12);
    const plain = await read();
    const zipped = await read({ "accept-encoding": "gzip" });
    const etag = zipped.headers.get("etag") ?? "";

    const again = await read({ "accept-encoding": "gzip", "if-none-match": etag });

    expect(zipped.headers.get("content-encoding")).toBe("gzip");
    expect(etag).toMatch(/^W\//);
    expect(etag).toBe(plain.headers.get("etag"));
    expect(again.status).toBe(304);
  });

  it("Given an `/auth` answer, when it is sent, then it has `Cache-Control: no-store`", async () => {
    const { gzipApp } = setupGzip(1);

    const res = await gzipApp.request("/auth/sms-codes", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
      body: JSON.stringify({ phone: "+15125550171" }),
    });

    expect(res.status).toBeLessThan(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

// B201 acceptance "Wiring": the worker createApp builds runs both messaging kinds.
// Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
describe("queue worker handlers", () => {
  it("Given the app is built, when the queue worker's handlers are listed, then 'messaging.review_request', 'messaging.stuck_job_alert' and 'messaging.job_added' (B435) each have one handler", async () => {
    const business = "0193b6a0-7c00-7000-8000-00000000000a";
    const job = "0193b6a0-7c00-7000-8000-0000000000c1";
    const due = [
      "messaging.review_request",
      "messaging.stuck_job_alert",
      "messaging.job_added",
    ].map((kind, n) => ({
      id: `0193b6a0-7c00-7000-8000-0000000000f${n + 1}`,
      business_id: business,
      kind,
      payload: { jobId: job },
      tries: 1,
      state: "waiting",
      requested_by: null,
      run_at: "2026-12-19T06:00:00.000Z",
    }));
    const db = createFakeDb((text) => {
      if (text.includes("claim_queue")) return due.splice(0, 1);
      if (text.includes("queue_failed")) return [{ state: "waiting" }];
      if (text.includes("review_request_email"))
        return [{ answer: { outcome: "skipped", reason: "not_found" } }];
      if (text.includes("alert_stuck_job"))
        return [{ answer: { outcome: "skipped", reason: "not_stuck" } }];
      if (text.includes("tell_job_added"))
        return [{ answer: { outcome: "skipped", reason: "gone" } }];
      return [];
    });
    const built = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
      db,
    });

    await built.queue.runDue();

    const marks = db.calls.filter((call) => /queue_done|queue_failed/.test(call.text));
    expect(marks.map((call) => [call.text.includes("queue_done"), call.params])).toEqual([
      [true, ["0193b6a0-7c00-7000-8000-0000000000f1"]],
      [true, ["0193b6a0-7c00-7000-8000-0000000000f2"]],
      [true, ["0193b6a0-7c00-7000-8000-0000000000f3"]],
    ]);
  });

  // B451 acceptance "The handler". Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
  it("Given the app is built, when the queue worker's handlers are listed, then `documents.invoice_email_failed` has one handler", async () => {
    const id = "0193b6a0-7c00-7000-8000-0000000000f4";
    const due = [
      {
        id,
        business_id: "0193b6a0-7c00-7000-8000-00000000000a",
        kind: "documents.invoice_email_failed",
        payload: {
          invoiceId: "0193b6a0-7c00-7000-8000-0000000000e1",
          emailId: "0193b6a0-7c00-7000-8000-0000000000e2",
        },
        tries: 1,
        state: "waiting",
        requested_by: null,
        run_at: "2026-12-23T06:00:00.000Z",
      },
    ];
    const db = createFakeDb((text) => {
      if (text.includes("claim_queue")) return due.splice(0, 1);
      if (text.includes("queue_failed")) return [{ state: "waiting" }];
      if (text.includes("settle_invoice_email")) return [{ answer: { outcome: "unchanged" } }];
      return [];
    });
    const built = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
      db,
    });

    await built.queue.runDue();

    const marks = db.calls.filter((call) => /queue_done|queue_failed/.test(call.text));
    expect(marks.map((call) => [call.text.includes("queue_done"), call.params])).toEqual([
      [true, [id]],
    ]);
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it("Given the app is built, when the queue worker's handlers are listed, then `messaging.estimate_email_failed` has one handler, which settles that email as failed", async () => {
    const id = "0193b6a0-7c00-7000-8000-0000000000f5";
    const due = [
      {
        id,
        business_id: "0193b6a0-7c00-7000-8000-00000000000a",
        kind: "messaging.estimate_email_failed",
        payload: {
          estimateId: "0193b6a0-7c00-7000-8000-0000000000e1",
          emailId: "0193b6a0-7c00-7000-8000-0000000000e2",
        },
        tries: 1,
        state: "waiting",
        requested_by: null,
        run_at: "2026-12-23T06:00:00.000Z",
      },
    ];
    const db = createFakeDb((text) => {
      if (text.includes("claim_queue")) return due.splice(0, 1);
      if (text.includes("queue_failed")) return [{ state: "waiting" }];
      if (text.includes("settle_estimate_email")) return [{ answer: { outcome: "unchanged" } }];
      return [];
    });
    const built = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
      db,
    });

    await built.queue.runDue();

    const marks = db.calls.filter((call) => /queue_done|queue_failed/.test(call.text));
    expect(marks.map((call) => [call.text.includes("queue_done"), call.params])).toEqual([
      [true, [id]],
    ]);
    const settled = db.calls.filter((call) => call.text.includes("settle_estimate_email"));
    expect(settled.map((call) => [call.userId, ...call.params])).toEqual([
      [
        "system",
        "0193b6a0-7c00-7000-8000-00000000000a",
        "0193b6a0-7c00-7000-8000-0000000000e1",
        "0193b6a0-7c00-7000-8000-0000000000e2",
        true,
      ],
    ]);
  });

  // B294 acceptance "Wiring". Spec: agent-os/specs/2026-12-20-1800-evening-summary
  it("Given the app is built, when the queue worker's handlers are listed, then 'messaging.evening_summary' has one handler", async () => {
    const due = [
      {
        id: "0193b6a0-7c00-7000-8000-0000000000f3",
        business_id: "0193b6a0-7c00-7000-8000-00000000000a",
        kind: "messaging.evening_summary",
        payload: { day: "2026-12-20" },
        tries: 1,
        state: "waiting",
        requested_by: null,
        run_at: "2026-12-21T00:00:00.000Z",
      },
    ];
    const db = createFakeDb((text) => {
      if (text.includes("claim_queue")) return due.splice(0, 1);
      if (text.includes("queue_failed")) return [{ state: "waiting" }];
      if (text.includes("messaging.evening_summary("))
        return [{ answer: { outcome: "skipped", reason: "already_sent" } }];
      return [];
    });
    const built = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: rejectAllTokens,
      db,
    });

    await built.queue.runDue();

    const marks = db.calls.filter((call) => /queue_done|queue_failed/.test(call.text));
    expect(marks.map((call) => [call.text.includes("queue_done"), call.params])).toEqual([
      [true, ["0193b6a0-7c00-7000-8000-0000000000f3"]],
    ]);
  });
});

// B318: the real logo reader holds the secret key, so only the files module gets it (ADR 0015,
// fourth allowed use). Spec: agent-os/specs/2026-12-21-2227-logo-reader
describe("logo reader wiring (B318)", () => {
  it("given `server.ts`, when the app is built, then the logo reader comes from `createLogoReader(config)` and goes only to the files module (the `/logo/{token}` route and the logo link maker), never to other modules, routes or jobs", () => {
    const server = readFileSync(join(__dirname, "server.ts"), "utf8");
    const appSource = readFileSync(join(__dirname, "app.ts"), "utf8");

    const serverUses = server.split("\n").filter((line) => /\blogoReader\b/.test(line));
    const handedOn = appSource
      .split("\n")
      .filter((line) => /\blogoReader\b/.test(line))
      .filter((line) => !/^\s*logoReader\?: LogoReader;$/.test(line))
      .filter((line) => !/^\s*logoReader: outsideTransaction\(/.test(line))
      .filter((line) => !/^\s*logoReader,$/.test(line));

    expect(serverUses.map((line) => line.trim())).toEqual([
      "logoReader: createLogoReader(config),",
    ]);
    expect(server).toMatch(
      /import \{[^}]*\bcreateLogoReader\b[^}]*\} from "\.\/integrations\/storage"/,
    );
    expect(handedOn).toHaveLength(1);
    expect(handedOn[0]).toContain("createFilesModule(");
  });
});

// B844. Spec: agent-os/specs/2026-12-27-0230-lost-database
describe("a lost database connection (B844)", () => {
  const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
  const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
  const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
  const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";
  const REQUEST_ID = "lost-request";
  const HOST = "db.internal";
  const PORT = "6543";

  /** What the driver throws: its message names the host. */
  const connectionLost = () =>
    Object.assign(new Error(`write CONNECTION_CLOSED ${HOST}:${PORT}`), {
      code: "CONNECTION_CLOSED",
    });

  function setup(
    answer: (text: string) => unknown[] = () => {
      throw connectionLost();
    },
  ) {
    const db = createFakeDb(answer);
    const lines: Record<string, unknown>[] = [];
    const reporter = createFakeErrorReporter();
    const lostApp = createApp({
      logger: createLogger("debug", {}, (line) => lines.push(JSON.parse(line))),
      errorReporter: reporter,
      verifyToken: async () => ({
        userId: OLIVE,
        businesses: { [BUSINESS]: ["settlement.manage"] },
      }),
      db,
    });
    const send = (method: string, path: string, body?: unknown) =>
      lostApp.request(path, {
        method,
        headers: {
          authorization: "Bearer t",
          "content-type": "application/json",
          "idempotency-key": KEY,
          "x-request-id": REQUEST_ID,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const callsOf = (name: string) => db.calls.filter((call) => call.text.includes(name)).length;
    return { send, callsOf, lines, captured: reporter.captured };
  }

  const settle = ["POST", "/v1/settlements", { businessId: BUSINESS, techId: ANN }] as const;

  it.each<[string, readonly [method: string, path: string, body?: unknown]]>([
    ["a `/v1` read", ["GET", `/v1/job-types?businessId=${BUSINESS}`]],
    ["a `/v1` write", settle],
    ["an `/auth` route", ["POST", "/auth/invites/preview", { token: "a".repeat(43) }]],
  ])(
    "Given a lost connection, when %s is called, then it is 503 with the usual body and `requestId`",
    async (_what, request) => {
      const { send } = setup();

      const response = await send(...request);

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: {
          code: "internal_error",
          message: "Something went wrong",
          requestId: REQUEST_ID,
        },
      });
    },
  );

  it("Given a lost connection, then one error line has the driver's code and the route, the error tracker gets it once, and the answer holds no host, port or driver code", async () => {
    const { send, lines, captured } = setup();

    const response = await send(...settle);

    expect(response.status).toBe(503);
    const errors = lines.filter((line) => line.severity === "ERROR");
    // The second is the access line of every 5xx: no reason in it.
    expect(errors.map((line) => line.message)).toEqual(["unexpected error", "request failed"]);
    const withCode = errors.filter((line) => JSON.stringify(line).includes("CONNECTION_CLOSED"));
    expect(withCode).toHaveLength(1);
    expect(withCode[0]).toMatchObject({ route: "/v1/settlements", requestId: REQUEST_ID });
    expect(captured).toHaveLength(1);
    expect(captured[0]).toMatchObject({
      error: { code: "CONNECTION_CLOSED" },
      context: { requestId: REQUEST_ID, route: "/v1/settlements" },
    });
    const told = await errorTextWithoutId(response, REQUEST_ID);
    for (const secret of [HOST, PORT, "CONNECTION_CLOSED"]) expect(told).not.toContain(secret);
  });

  it("Given an idempotent write whose connection is lost, then the API runs it once, not again by itself", async () => {
    const { send, callsOf } = setup((text) => {
      if (text.includes("claim_idempotency_key")) return [{ claim: { outcome: "new" } }];
      if (text.includes("save_idempotency_answer")) throw connectionLost();
      if (!text.includes("close_settlement")) return [{}];
      const settlement = {
        id: "0193b6a0-7c00-7000-8000-0000000000d1",
        business_id: BUSINESS,
        tech_id: ANN,
        amount_cents: -1000,
        entry_count: 1,
        closed_at: "2026-12-11T05:00:00.123456+00:00",
        closed_by: OLIVE,
      };
      return [{ answer: { outcome: "closed", settlement } }];
    });

    const response = await send(...settle);

    expect(response.status).toBe(503);
    expect(callsOf("close_settlement")).toBe(1);
    expect(callsOf("save_idempotency_answer")).toBe(1);
  });
});
