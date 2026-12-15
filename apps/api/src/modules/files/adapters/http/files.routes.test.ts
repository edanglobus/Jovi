// Spec: agent-os/specs/2026-12-15-1030-storage-base and 2026-12-15-1600-upload-limits (B202).
// Lines that need the real rules of the database (rows, rights, finish, pending cap) are in
// files.routes.db.test.ts.
import { type ApiError, apiRoutes, type PermissionKey } from "@jovi/shared";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "../../../../app";
import {
  createFakeFileStorage,
  createFileStorage,
  type FileStorage,
} from "../../../../integrations/storage";
import { loadConfig } from "../../../../platform/config";
import { createFakeDb } from "../../../../platform/db";
import {
  type AppEnv,
  type Caller,
  createErrorHandler,
  requestContext,
} from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryRateLimits, type RateLimits } from "../../../../platform/rate-limit";
import { createFilesModule, mountFileRoutes } from "../../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000f1";
const MB = 1024 * 1024;
const PATH = `${BUSINESS}/${JOB}/${PHOTO}`;

const AL = "0193b6a0-7c00-7000-8000-0000000000a2";

const tokens: Record<string, { userId: string; keys: PermissionKey[] }> = {
  "olive-token": { userId: OLIVE, keys: ["job.view_all", "job.update_status"] },
  "ann-token": { userId: ANN, keys: ["job.accept", "job.update_status"] },
  "al-token": { userId: AL, keys: ["job.accept", "job.update_status"] },
  // Sees every job but may not move one: no job.update_status.
  "viewer-token": { userId: OLIVE, keys: ["job.view_all"] },
};

/**
 * A database that answers like the files functions: every start is started at PATH in
 * job-media (or `startAnswer` when given), every read target is PATH.
 */
function setup(
  options: { storage?: FileStorage; startAnswer?: unknown; rateLimits?: RateLimits } = {},
) {
  const db = createFakeDb((text) => {
    if (text.includes("files.start_upload"))
      return [
        {
          answer: options.startAnswer ?? { outcome: "started", bucket: "job-media", path: PATH },
        },
      ];
    if (text.includes("files.read_target"))
      return [{ answer: { outcome: "found", bucket: "job-media", path: PATH } }];
    return [{ answer: { outcome: "not_found" } }];
  });
  const storage = createFakeFileStorage();
  const lines: string[] = [];
  const app = createApp({
    logger: createLogger("debug", {}, (line) => lines.push(line)),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = tokens[token];
      if (!found) throw new Error("unknown test token");
      const caller: Caller & { accessToken: string } = {
        userId: found.userId,
        businesses: { [BUSINESS]: found.keys },
        accessToken: token,
      };
      return caller;
    },
    db,
    storage: options.storage ?? storage,
    ...(options.rateLimits ? { rateLimits: options.rateLimits } : {}),
  });
  const send = (method: string, path: string, token: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { app, db, storage, lines, send };
}

const startBody = (overrides: Record<string, unknown> = {}) => ({
  id: PHOTO,
  businessId: BUSINESS,
  jobId: JOB,
  kind: "photo",
  mimeType: "image/jpeg",
  sizeBytes: 400_000,
  sha256: "a".repeat(64),
  ...overrides,
});

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const logged = (lines: string[]) =>
  lines.map((line) => JSON.parse(line) as Record<string, unknown>);

describe("POST /v1/attachments", () => {
  it("Given a photo of type application/pdf, when it is started, then the answer is 400 validation_failed and nothing is saved", async () => {
    const { send, db, storage } = setup();

    const response = await send(
      "POST",
      "/v1/attachments",
      "ann-token",
      startBody({ mimeType: "application/pdf" }),
    );

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
    expect(storage.calls).toEqual([]);
  });

  it("Given a photo over 5 MB, when it is started, then the answer is 400 validation_failed and nothing is saved", async () => {
    const { send, db, storage } = setup();

    const response = await send(
      "POST",
      "/v1/attachments",
      "ann-token",
      startBody({ sizeBytes: 5 * MB + 1 }),
    );

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
    expect(storage.calls).toEqual([]);
  });

  it("Given a start, when the answer is read, then the link points at Storage and no API route takes file bytes", async () => {
    const { send, storage } = setup();

    const response = await send("POST", "/v1/attachments", "ann-token", startBody());
    const answer = (await response.json()) as {
      attachmentId: string;
      upload: { url: string; method: string };
    };
    const bytes = await send("PUT", new URL(answer.upload.url).pathname, "ann-token");

    expect(response.status).toBe(201);
    expect(answer.attachmentId).toBe(PHOTO);
    expect(answer.upload.method).toBe("PUT");
    expect(new URL(answer.upload.url).host).not.toBe("localhost");
    expect(new URL(answer.upload.url).pathname).toContain(`/job-media/${PATH}`);
    expect(storage.calls).toEqual([
      { op: "signUpload", bucket: "job-media", path: PATH, accessToken: "ann-token" },
    ]);
    // The API never takes the bytes: every route's body is a small JSON object (or a union of
    // them, like closeJob's), and the Storage path is not an API route.
    const isJsonObject = (schema: unknown) =>
      schema instanceof z.ZodObject ||
      (schema instanceof z.ZodUnion &&
        schema.options.every((option: unknown) => option instanceof z.ZodObject));
    for (const route of apiRoutes) {
      const body = (route as { body?: unknown }).body;
      expect(body === undefined || isJsonObject(body), route.id).toBe(true);
    }
    expect(bytes.status).toBe(404);
  });
});

describe("GET /v1/attachments/{attachmentId}/link", () => {
  it("Given Storage refuses to sign, when a link is asked for, then the answer is 404", async () => {
    const { send, storage } = setup();
    const linkPath = `/v1/attachments/${PHOTO}/link?businessId=${BUSINESS}`;
    const signed = await send("GET", linkPath, "olive-token");
    storage.fail = "refused";

    const response = await send("GET", linkPath, "olive-token");

    // The same call answers 200 while Storage signs, so the 404 is Storage's refusal.
    expect(signed.status).toBe(200);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });
});

describe("when Storage does not sign", () => {
  it("Given Storage is down, when a link is asked for, then the answer is 503 storage_unavailable and the error log names the step and status", async () => {
    const { send, storage, lines } = setup();
    storage.fail = "unavailable";

    const response = await send(
      "GET",
      `/v1/attachments/${PHOTO}/link?businessId=${BUSINESS}`,
      "olive-token",
    );

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("storage_unavailable");
    const failure = logged(lines).find((entry) => entry.message === "unexpected error");
    const cause = JSON.stringify(failure?.error);
    expect(cause).toContain("sign_read");
    expect(cause).toContain("503");
  });

  it("Given Storage refuses at start, when a file is started, then the answer is 404 and a warning names the step and status only", async () => {
    const { send, storage, lines } = setup();
    storage.fail = "refused";

    const response = await send("POST", "/v1/attachments", "ann-token", startBody());

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    const warning = logged(lines).find((entry) => entry.message === "storage refused a link");
    expect(warning).toMatchObject({ severity: "WARNING", step: "sign_upload", status: 403 });
  });

  it("Given APP_ENV staging with no Storage set up, when a file is started, then the answer is 503 storage_unavailable and no fake link is handed out", async () => {
    const storage = createFileStorage(
      loadConfig({
        TRUSTED_PROXY_COUNT: "1",
        LIMITS_HMAC_SECRET: "l".repeat(32),
        APP_ENV: "staging",
        GOOGLE_MAPS_API_KEY: "maps-key",
      }),
    );
    const { send } = setup({ storage });

    const response = await send("POST", "/v1/attachments", "ann-token", startBody());
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(text).toContain("storage_unavailable");
    expect(text).not.toContain("storage.fake.invalid");
  });
});

describe("a caller without an access token", () => {
  it("Given the caller has no access token, when a file is started, then the answer is a generic 500 and the reason is only in the log", async () => {
    const lines: string[] = [];
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("debug", {}, (line) => lines.push(line))));
    app.onError(createErrorHandler(createFakeErrorReporter()));
    app.use("/v1/*", async (c, next) => {
      c.set("caller", { userId: ANN, businesses: { [BUSINESS]: ["job.update_status"] } });
      await next();
    });
    const db = createFakeDb(() => [
      { answer: { outcome: "started", bucket: "job-media", path: PATH } },
    ]);
    mountFileRoutes(
      app,
      createFilesModule({
        db,
        storage: createFakeFileStorage(),
        rateLimits: createMemoryRateLimits(),
      }),
    );

    const response = await app.request("/v1/attachments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(startBody()),
    });

    expect(response.status).toBe(500);
    const error = await errorOf(response);
    expect(error.code).toBe("internal_error");
    expect(error.message).toBe("Something went wrong");
    expect(lines.join("\n")).toContain("access token");
  });
});

describe("files permissions", () => {
  it("Given a person without job.update_status, when they start or finish, then they get 403 permission_denied", async () => {
    const { send, db, storage } = setup();

    const start = await send("POST", "/v1/attachments", "viewer-token", startBody());
    const finish = await send("POST", `/v1/attachments/${PHOTO}/finish`, "viewer-token", {
      businessId: BUSINESS,
    });

    expect(start.status).toBe(403);
    expect((await errorOf(start)).code).toBe("permission_denied");
    expect(finish.status).toBe(403);
    expect((await errorOf(finish)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
    expect(storage.calls).toEqual([]);
  });

  it("Given any files route, when the call is logged, then no signed url, token or access token is in the log", async () => {
    const { send, storage, lines } = setup();

    const started = await send("POST", "/v1/attachments", "ann-token", startBody());
    const link = await send(
      "GET",
      `/v1/attachments/${PHOTO}/link?businessId=${BUSINESS}`,
      "olive-token",
    );
    await send("POST", `/v1/attachments/${PHOTO}/finish`, "ann-token", { businessId: BUSINESS });
    await send("GET", `/v1/jobs/${JOB}/attachments?businessId=${BUSINESS}`, "olive-token");
    storage.fail = "unavailable";
    const down = await send("POST", "/v1/attachments", "ann-token", startBody());
    storage.fail = "refused";
    await send("GET", `/v1/attachments/${PHOTO}/link?businessId=${BUSINESS}`, "olive-token");

    expect(started.status).toBe(201);
    expect(link.status).toBe(200);
    expect(down.status).toBe(503);
    const uploadUrl = ((await started.json()) as { upload: { url: string } }).upload.url;
    const readUrl = ((await link.json()) as { url: string }).url;
    const secrets = [
      uploadUrl,
      readUrl,
      new URL(uploadUrl).search,
      new URL(readUrl).search,
      "ann-token",
      "olive-token",
    ].filter((secret) => secret.length > 1);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      for (const secret of secrets) expect(line).not.toContain(secret);
    }
  });
});

describe("start rate (B202)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const startMany = async (send: ReturnType<typeof setup>["send"], token: string, n: number) => {
    for (let i = 0; i < n; i++) {
      const response = await send("POST", "/v1/attachments", token, startBody());
      expect(response.status, `start ${i + 1}`).toBe(201);
    }
  };
  const startsSaved = (db: ReturnType<typeof setup>["db"]) =>
    db.calls.filter((call) => call.text.includes("files.start_upload")).length;

  it("Given a person who started 60 files in the window, when they start one more, then the answer is 429 rate_limited and the database is not called", async () => {
    const { send, db, storage } = setup();
    await startMany(send, "ann-token", 60);
    const dbCalls = db.calls.length;
    const storageCalls = storage.calls.length;

    const response = await send("POST", "/v1/attachments", "ann-token", startBody());

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(db.calls.length).toBe(dbCalls);
    expect(storage.calls.length).toBe(storageCalls);
  });

  // B178: spec agent-os/specs/2026-12-15-1948-shared-rate-limits ("Per-route limits move to the shared store").
  it("Given the attachment start limit (60 per user in 15 minutes), when it runs on the shared store, then its route tests pass unchanged (two API instances share one count)", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = setup({ rateLimits });
    const second = setup({ rateLimits });
    await startMany(first.send, "ann-token", 30);
    await startMany(second.send, "ann-token", 30);
    const dbCalls = first.db.calls.length;

    const response = await first.send("POST", "/v1/attachments", "ann-token", startBody());

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(first.db.calls.length).toBe(dbCalls);
  });

  it("Given one person refused by the start rate, when another person of the business starts a file, then it works", async () => {
    const { send } = setup();
    await startMany(send, "ann-token", 60);
    const refused = await send("POST", "/v1/attachments", "ann-token", startBody());

    const other = await send("POST", "/v1/attachments", "al-token", startBody());

    expect(refused.status).toBe(429);
    expect(other.status).toBe(201);
  });

  it("Given a refused person, when the window has passed, then they can start again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = Date.parse("2026-12-15T16:00:00Z");
    vi.setSystemTime(t0);
    const { send } = setup();
    await startMany(send, "ann-token", 60);
    const refused = await send("POST", "/v1/attachments", "ann-token", startBody());
    vi.setSystemTime(t0 + 15 * 60 * 1000 + 1);

    const again = await send("POST", "/v1/attachments", "ann-token", startBody());

    expect(refused.status).toBe(429);
    expect(again.status).toBe(201);
  });

  it("Given a person without `job.update_status`, when they start files, then they get 403 `permission_denied` and no tries are spent", async () => {
    const { send, db } = setup();
    // viewer-token is Olive without job.update_status; olive-token is Olive with it.
    const denied: number[] = [];
    for (let i = 0; i < 61; i++) {
      const response = await send("POST", "/v1/attachments", "viewer-token", startBody());
      denied.push(response.status);
    }
    const deniedCode = (
      await errorOf(await send("POST", "/v1/attachments", "viewer-token", startBody()))
    ).code;

    const allowed = await send("POST", "/v1/attachments", "olive-token", startBody());

    expect(new Set(denied)).toEqual(new Set([403]));
    expect(deniedCode).toBe("permission_denied");
    expect(allowed.status).toBe(201);
    // The 403s spent none of Olive's 60 tries: 59 more still start.
    await startMany(send, "olive-token", 59);
    expect(startsSaved(db)).toBe(60);
    const over = await send("POST", "/v1/attachments", "olive-token", startBody());
    expect(over.status).toBe(429);
  });
});

describe("pending cap (B202)", () => {
  it("Given the start route, when it calls the database, then it sends the caps from the files limits constants", async () => {
    const { send, db } = setup();
    // Loaded here so only this line fails while limits.ts is missing.
    const limits = (await import("../../application/limits")) as Record<string, number>;

    const response = await send("POST", "/v1/attachments", "ann-token", startBody());

    expect(response.status).toBe(201);
    expect(limits).toMatchObject({
      MAX_PENDING_PER_JOB: 20,
      MAX_PENDING_PER_USER: 50,
      PENDING_COUNT_HOURS: 24,
    });
    const call = db.calls.find((c) => c.text.includes("files.start_upload"));
    expect(call?.params.slice(-3)).toEqual([
      limits.MAX_PENDING_PER_JOB,
      limits.MAX_PENDING_PER_USER,
      limits.PENDING_COUNT_HOURS,
    ]);
  });

  it("Given a refused call, when it is logged, then the log has the limit name and no file id, path, link or token", async () => {
    const perJob = setup({ startAnswer: { outcome: "too_many_pending", limit: "job" } });
    const perUser = setup({ startAnswer: { outcome: "too_many_pending", limit: "user" } });
    const rate = setup();
    for (let i = 0; i < 60; i++)
      await rate.send("POST", "/v1/attachments", "ann-token", startBody());

    const jobRefused = await perJob.send("POST", "/v1/attachments", "ann-token", startBody());
    const userRefused = await perUser.send("POST", "/v1/attachments", "ann-token", startBody());
    const rateRefused = await rate.send("POST", "/v1/attachments", "ann-token", startBody());

    expect(jobRefused.status).toBe(429);
    expect((await errorOf(jobRefused)).code).toBe("too_many_pending_files");
    expect(userRefused.status).toBe(429);
    expect((await errorOf(userRefused)).code).toBe("too_many_pending_files");
    expect(rateRefused.status).toBe(429);
    const warningsOf = (lines: string[]) =>
      JSON.stringify(logged(lines).filter((entry) => entry.severity === "WARNING"));
    expect(warningsOf(perJob.lines)).toContain("attachment_pending_per_job");
    expect(warningsOf(perUser.lines)).toContain("attachment_pending_per_user");
    expect(warningsOf(rate.lines)).toContain("attachment_start_per_user");
    const refusedLines = [...perJob.lines, ...perUser.lines, rate.lines.at(-1) ?? ""];
    for (const line of refusedLines) {
      for (const secret of [PHOTO, PATH, "storage.fake", "ann-token"]) {
        expect(line).not.toContain(secret);
      }
    }
  });
});
