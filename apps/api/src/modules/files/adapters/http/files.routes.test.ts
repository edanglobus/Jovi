// Spec: agent-os/specs/2026-12-15-1030-storage-base, 2026-12-15-1600-upload-limits (B202),
// 2026-12-15-2030-upload-retry-after (B223: retries of one id, Retry-After) and
// 2026-12-21-0631-close-photo-view (B314: the close photo of a done job).
// Lines that need the real rules of the database (rows, rights, finish, pending cap) are in
// files.routes.db.test.ts.
import { randomUUID } from "node:crypto";
import { type ApiError, apiRoutes, type PermissionKey } from "@jovi/shared";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApp } from "../../../../app";
import {
  createFakeFileStorage,
  createFileStorage,
  createOffLogoReader,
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
import { createTestUses } from "../../../../platform/testing";
import { realVendors } from "../../../../platform/testing/cloud-env";
import { createFilesModule, mountFileRoutes } from "../../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000f1";
const MB = 1024 * 1024;
const PATH = `${BUSINESS}/${JOB}/${PHOTO}`;

const AL = "0193b6a0-7c00-7000-8000-0000000000a2";
const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";

/** What files.close_photo answers for a done job with a ready photo taken by Dani (B314). */
const CLOSE_PHOTO_FOUND = {
  outcome: "found",
  id: PHOTO,
  bucket: "job-media",
  path: PATH,
  created_at: "2026-11-30 21:18:00.123456+00",
  taker_name: "Dani",
};

const tokens: Record<string, { userId: string; keys: PermissionKey[]; more?: string[] }> = {
  "olive-token": { userId: OLIVE, keys: ["job.view_all", "job.update_status"] },
  "ann-token": { userId: ANN, keys: ["job.accept", "job.update_status"] },
  // Ann, also a member of a second business (B223: the start limit is per person).
  "ann-two-token": {
    userId: ANN,
    keys: ["job.accept", "job.update_status"],
    more: [BUSINESS_B],
  },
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
          answer: options.startAnswer ?? {
            outcome: "started",
            bucket: "job-media",
            path: PATH,
            tech_id: ANN,
          },
        },
      ];
    if (text.includes("files.read_target"))
      return [{ answer: { outcome: "found", bucket: "job-media", path: PATH } }];
    if (text.includes("files.close_photo")) return [{ answer: CLOSE_PHOTO_FOUND }];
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
        businesses: Object.fromEntries(
          [BUSINESS, ...(found.more ?? [])].map((business) => [business, found.keys]),
        ),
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

/** A file id never sent before (B223: only new ids spend a start). */
const newId = () => randomUUID();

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
        RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
        ...realVendors,
        APP_ENV: "staging",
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
        logoReader: createOffLogoReader(),
        emailLinks: {
          secret: "test-email-link-secret-0123456789abcdef",
          publicApiUrl: "https://api.example.com",
        },
        uses: createTestUses(),
        logger: createLogger("fatal"),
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
      const response = await send("POST", "/v1/attachments", token, startBody({ id: newId() }));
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

    const response = await send("POST", "/v1/attachments", "ann-token", startBody({ id: newId() }));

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

    const response = await first.send(
      "POST",
      "/v1/attachments",
      "ann-token",
      startBody({ id: newId() }),
    );

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(first.db.calls.length).toBe(dbCalls);
  });

  it("Given one person refused by the start rate, when another person of the business starts a file, then it works", async () => {
    const { send } = setup();
    await startMany(send, "ann-token", 60);
    const refused = await send("POST", "/v1/attachments", "ann-token", startBody({ id: newId() }));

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
    const refused = await send("POST", "/v1/attachments", "ann-token", startBody({ id: newId() }));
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
    const over = await send("POST", "/v1/attachments", "olive-token", startBody({ id: newId() }));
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
      await rate.send("POST", "/v1/attachments", "ann-token", startBody({ id: newId() }));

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

// B223: spec agent-os/specs/2026-12-15-2030-upload-retry-after ("Start route", "Permissions").
describe("start retries and Retry-After (B223)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  type Send = ReturnType<typeof setup>["send"];
  const start = (send: Send, token: string, id: string, businessId = BUSINESS) =>
    send("POST", "/v1/attachments", token, startBody({ id, businessId }));
  /** Starts `n` new ids, each must answer 201; answers the ids. */
  const startNew = async (send: Send, token: string, n: number) => {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const id = newId();
      const response = await start(send, token, id);
      expect(response.status, `new id ${i + 1}`).toBe(201);
      ids.push(id);
    }
    return ids;
  };
  /** Sends one id `n` times, each must answer 201. */
  const retry = async (send: Send, token: string, id: string, n: number) => {
    for (let i = 0; i < n; i++) {
      const response = await start(send, token, id);
      expect(response.status, `retry ${i + 1}`).toBe(201);
    }
  };
  const startsSaved = (db: ReturnType<typeof setup>["db"]) =>
    db.calls.filter((call) => call.text.includes("files.start_upload")).length;
  /** Whole seconds, at least 1; null when the header is missing. */
  const retryAfterOf = (response: Response) => {
    const header = response.headers.get("retry-after");
    return header === null ? null : Number(header);
  };
  const expectRateLimited = async (response: Response) => {
    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    const seconds = retryAfterOf(response);
    expect(seconds, "Retry-After").not.toBeNull();
    expect(Number.isInteger(seconds)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(1);
  };

  it("Given a person who started 60 new files in the window, when they start one of those ids again, then it is started and the database is called", async () => {
    const { send, db } = setup();
    const ids = await startNew(send, "ann-token", 60);
    const saved = startsSaved(db);

    const response = await start(send, "ann-token", ids[0] ?? "");

    expect(response.status).toBe(201);
    expect(startsSaved(db)).toBe(saved + 1);
  });

  it("Given a person who started 60 new files in the window, when they start a new id, then the answer is 429 `rate_limited` with a `Retry-After` header and the database is not called", async () => {
    const { send, db, storage } = setup();
    await startNew(send, "ann-token", 60);
    const dbCalls = db.calls.length;
    const storageCalls = storage.calls.length;

    const response = await start(send, "ann-token", newId());

    await expectRateLimited(response);
    expect(db.calls.length).toBe(dbCalls);
    expect(storage.calls.length).toBe(storageCalls);
  });

  it("Given a refused new id, when the person sends that id again in the window, then it is still refused (it was not counted as started)", async () => {
    const { send, db } = setup();
    await startNew(send, "ann-token", 60);
    const refusedId = newId();
    const first = await start(send, "ann-token", refusedId);
    const dbCalls = db.calls.length;

    const again = await start(send, "ann-token", refusedId);
    const andAgain = await start(send, "ann-token", refusedId);

    await expectRateLimited(first);
    await expectRateLimited(again);
    await expectRateLimited(andAgain);
    expect(db.calls.length).toBe(dbCalls);
  });

  it("Given one id started and then sent again 10 times in the window, when it is sent once more, then the answer is 429 `rate_limited` with `Retry-After` and the database is not called", async () => {
    const { send, db } = setup();
    await retry(send, "ann-token", PHOTO, 11);
    const dbCalls = db.calls.length;

    const response = await start(send, "ann-token", PHOTO);

    await expectRateLimited(response);
    expect(db.calls.length).toBe(dbCalls);
  });

  it("Given a person who retried one id 10 times, when they start a new id, then it works (retries spent no start budget)", async () => {
    const { send } = setup();
    await retry(send, "ann-token", PHOTO, 11);
    // 1 start for PHOTO + 58 more: the budget has exactly one start left.
    await startNew(send, "ann-token", 58);

    const response = await start(send, "ann-token", newId());

    expect(response.status).toBe(201);
  });

  it("Given a person refused at minute 5 of a 15-minute window, when the 429 is read, then `Retry-After` is 600 (the seconds left, rounded up)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = Date.parse("2026-12-15T20:30:00Z");
    vi.setSystemTime(t0);
    const { send } = setup();
    await startNew(send, "ann-token", 60);
    vi.setSystemTime(t0 + 5 * 60 * 1000);

    const response = await start(send, "ann-token", newId());

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("600");
  });

  it("Given an id sent again after the window has passed, when it is started, then it counts as a new id and spends one start", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = Date.parse("2026-12-15T20:30:00Z");
    vi.setSystemTime(t0);
    const { send } = setup();
    await start(send, "ann-token", PHOTO);
    vi.setSystemTime(t0 + 15 * 60 * 1000 + 1);

    const again = await start(send, "ann-token", PHOTO);

    expect(again.status).toBe(201);
    // PHOTO spent one start of the new window: 59 new ids fill it.
    await startNew(send, "ann-token", 59);
    await expectRateLimited(await start(send, "ann-token", newId()));
  });

  it("Given two API instances on one store, when a person starts an id on one and sends it again on the other, then the second is a retry and spends no start", async () => {
    const rateLimits = createMemoryRateLimits({ now: () => Date.now() });
    const first = setup({ rateLimits });
    const second = setup({ rateLimits });
    await start(first.send, "ann-token", PHOTO);

    const again = await start(second.send, "ann-token", PHOTO);

    expect(again.status).toBe(201);
    // Only PHOTO spent a start: 59 new ids still start, the next is refused.
    await startNew(second.send, "ann-token", 59);
    await expectRateLimited(await start(first.send, "ann-token", newId()));
  });

  it("Given a 429 `too_many_pending_files`, when it is read, then it has no `Retry-After` header", async () => {
    const { send } = setup({ startAnswer: { outcome: "too_many_pending", limit: "user" } });

    const response = await start(send, "ann-token", PHOTO);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("too_many_pending_files");
    expect(response.headers.get("retry-after")).toBeNull();
  });

  it("Given a refused call, when it is logged, then the log has the limit name and no file id, user id or key", async () => {
    const budget = setup();
    const retries = setup();
    await startNew(budget.send, "ann-token", 60);
    await retry(retries.send, "ann-token", PHOTO, 11);

    const budgetRefused = await start(budget.send, "ann-token", PHOTO);
    const retryRefused = await start(retries.send, "ann-token", PHOTO);

    expect(budgetRefused.status).toBe(429);
    expect(retryRefused.status).toBe(429);
    const warningsOf = (lines: string[]) =>
      JSON.stringify(logged(lines).filter((entry) => entry.severity === "WARNING"));
    expect(warningsOf(budget.lines)).toContain("attachment_start_per_user");
    expect(warningsOf(retries.lines)).toContain("attachment_start_retry");
    const warningLines = [...budget.lines, ...retries.lines].filter((line) =>
      logged([line]).some((entry) => entry.severity === "WARNING"),
    );
    expect(warningLines.length).toBeGreaterThanOrEqual(2);
    for (const line of warningLines) {
      for (const secret of [PHOTO, ANN, `${ANN}:${PHOTO}`, "ann-token"]) {
        expect(line).not.toContain(secret);
      }
    }
  });

  it("Given a person without `job.update_status`, when they start or retry a file, then they get 403 `permission_denied` and no start or retry is counted", async () => {
    const { send } = setup();
    // viewer-token is Olive without job.update_status; olive-token is Olive with it.
    const denied: Response[] = [];
    for (let i = 0; i < 12; i++) denied.push(await start(send, "viewer-token", PHOTO));
    denied.push(await start(send, "viewer-token", newId()));

    const statuses = denied.map((response) => response.status);

    expect(new Set(statuses)).toEqual(new Set([403]));
    expect((await errorOf(denied[0] as Response)).code).toBe("permission_denied");
    // None of it counted: PHOTO is new for Olive with its 10 retries, and 59 new ids still start.
    await retry(send, "olive-token", PHOTO, 11);
    await startNew(send, "olive-token", 59);
  });

  it("Given tech A who started an id, when tech B sends the same id, then B's call is a new id for B (spends B's start) and the database answers as before (409 or 404)", async () => {
    const options: { startAnswer?: unknown } = {};
    const { send, db } = setup(options);
    await start(send, "ann-token", PHOTO);
    options.startAnswer = { outcome: "taken" };
    const saved = startsSaved(db);

    const taken = await start(send, "al-token", PHOTO);

    expect(taken.status).toBe(409);
    expect((await errorOf(taken)).code).toBe("attachment_id_taken");
    expect(startsSaved(db)).toBe(saved + 1);
    // PHOTO spent one of Al's starts: 59 new ids fill his window.
    options.startAnswer = undefined;
    await startNew(send, "al-token", 59);
    await expectRateLimited(await start(send, "al-token", newId()));
  });

  it("Given a person in business A at the start limit, when they start a file in business B, then they are still refused (the limit is per person across businesses, as B202)", async () => {
    const { send, db } = setup();
    await startNew(send, "ann-two-token", 60);
    const dbCalls = db.calls.length;

    const response = await start(send, "ann-two-token", newId(), BUSINESS_B);

    await expectRateLimited(response);
    expect(db.calls.length).toBe(dbCalls);
  });
});

describe("GET /v1/jobs/{jobId}/close-photo (B314)", () => {
  const closePhotoPath = `/v1/jobs/${JOB}/close-photo?businessId=${BUSINESS}`;

  it("Given the same photo, when the owner asks twice, then each answer carries a newly signed link", async () => {
    const { send, storage } = setup();

    const first = await send("GET", closePhotoPath, "olive-token");
    const second = await send("GET", closePhotoPath, "olive-token");

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const one = (await first.json()) as { photo: { attachmentId: string; url: string } };
    const two = (await second.json()) as { photo: { attachmentId: string; url: string } };
    expect(one.photo.attachmentId).toBe(PHOTO);
    expect(two.photo.attachmentId).toBe(PHOTO);
    expect(two.photo.url).not.toBe(one.photo.url);
    expect(storage.calls.filter((call) => call.op === "signRead")).toHaveLength(2);
  });

  it("Given Storage can't be reached, when the owner asks, then the answer is 503 `storage_unavailable` and no url is in the body or the log", async () => {
    const { send, storage, lines } = setup();
    storage.fail = "unavailable";

    const response = await send("GET", closePhotoPath, "olive-token");
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(text).toContain("storage_unavailable");
    expect(text).not.toContain("https://");
    expect(storage.calls).toEqual([
      expect.objectContaining({ op: "signRead", bucket: "job-media", path: PATH, seconds: 300 }),
    ]);
    for (const line of lines) {
      expect(line).not.toContain("storage.fake.invalid");
      expect(line).not.toContain("olive-token");
    }
  });

  it("Given Storage refuses to sign, when the owner asks, then the answer is 404 `not_found` and a warning is logged with the step and status only", async () => {
    const { send, storage, lines } = setup();
    const signed = await send("GET", closePhotoPath, "olive-token");
    storage.fail = "refused";

    const response = await send("GET", closePhotoPath, "olive-token");

    // The same call answers 200 while Storage signs, so the 404 is Storage's refusal.
    expect(signed.status).toBe(200);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    const warning = logged(lines).find((entry) => entry.message === "storage refused a link");
    expect(warning).toMatchObject({ severity: "WARNING", step: "sign_read", status: 403 });
    const warningText = JSON.stringify(warning);
    expect(warningText).not.toContain(PATH);
    expect(warningText).not.toContain("olive-token");
  });

  it("Given a caller who is not a member of the business, when they ask, then the answer is 404 `not_found`", async () => {
    const { send, db, storage } = setup();
    const member = await send("GET", closePhotoPath, "olive-token");
    const callsBefore = db.calls.length;

    const response = await send(
      "GET",
      `/v1/jobs/${JOB}/close-photo?businessId=${BUSINESS_B}`,
      "olive-token",
    );

    // The same route answers a member, so the 404 is the membership check.
    expect(member.status).toBe(200);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toHaveLength(callsBefore);
    expect(storage.calls.filter((call) => call.op === "signRead")).toHaveLength(1);
  });

  it("Given no sign-in, when anyone asks, then the answer is 401 `not_signed_in`", async () => {
    const { app, db, storage } = setup();
    const signedIn = await app.request(closePhotoPath, {
      headers: { authorization: "Bearer olive-token" },
    });
    const callsBefore = db.calls.length;

    const response = await app.request(closePhotoPath);

    // The route exists and answers a signed-in owner, so the 401 is the sign-in check.
    expect(signedIn.status).toBe(200);
    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
    expect(db.calls).toHaveLength(callsBefore);
    expect(storage.calls.filter((call) => call.op === "signRead")).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577; the rows are in files.routes.db.test.ts)
describe("a photo is for the tech the person saw", () => {
  /** What files.start_upload answers when the job is `techId`'s now (null: nobody's). */
  const startedFor = (techId: string | null) => ({
    outcome: "started",
    bucket: "job-media",
    path: PATH,
    tech_id: techId,
  });
  const oliveStarts = async (startAnswer: unknown, more: Record<string, unknown> = {}) => {
    const { send, storage } = setup({ startAnswer });
    const response = await send("POST", "/v1/attachments", "olive-token", startBody(more));
    return { response, signed: storage.calls };
  };

  it("Given Olive's own job, when she starts a photo with her id as `techId`, then she gets a link", async () => {
    const { response, signed } = await oliveStarts(startedFor(OLIVE), { techId: OLIVE });

    expect(response.status).toBe(201);
    expect(signed).toHaveLength(1);
  });

  it.each([
    ["Mike's now", AL],
    ["nobody's", null],
  ])(
    "Given a job that is %s, when Olive starts a photo with her id, then 409 `job_tech_changed` and nothing is signed",
    async (_, techId) => {
      const { response, signed } = await oliveStarts(startedFor(techId), { techId: OLIVE });

      expect(response.status).toBe(409);
      expect((await errorOf(response)).code).toBe("job_tech_changed");
      expect(signed).toEqual([]);
    },
  );

  it("Given Mike's job, when Olive starts a photo with no `techId`, then she gets a link, as today", async () => {
    const { response, signed } = await oliveStarts(startedFor(AL));

    expect(response.status).toBe(201);
    expect(signed).toHaveLength(1);
  });
});

// B684. Spec: agent-os/specs/2026-12-25-2350-paid-features/b684.md (Photos, the failing check)
describe("counting a finished photo", () => {
  it("Given the check fails, when a photo is finished, then the answer is the same as always and one warn line has only a code", async () => {
    const lines: string[] = [];
    const db = createFakeDb((text) => {
      if (text.includes("billing.take"))
        throw Object.assign(new Error(`secret ${PATH}`), { code: "57014" });
      return [
        {
          answer: {
            outcome: "finished",
            id: PHOTO,
            business_id: BUSINESS,
            job_id: JOB,
            kind: "photo",
            mime_type: "image/jpeg",
            size_bytes: 390_000,
            sha256: "a".repeat(64),
            uploaded_by: ANN,
            created_at: "2026-11-30 21:18:00.123456+00",
          },
        },
      ];
    });
    const app = createApp({
      logger: createLogger("debug", {}, (line) => lines.push(line)),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => ({
        userId: ANN,
        businesses: { [BUSINESS]: ["job.update_status"] },
        accessToken: "ann-token",
      }),
      db,
    });

    const response = await app.request(`/v1/attachments/${PHOTO}/finish`, {
      method: "POST",
      headers: { authorization: "Bearer ann-token", "content-type": "application/json" },
      body: JSON.stringify({ businessId: BUSINESS }),
    });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { attachment: { id: string } }).attachment.id).toBe(PHOTO);
    const warns = logged(lines).filter((line) => /warn/i.test(String(line.severity ?? line.level)));
    expect(warns).toEqual([
      expect.objectContaining({ message: "photo not counted", reason: "57014" }),
    ]);
    expect(JSON.stringify(warns)).not.toContain("secret");
  });
});
