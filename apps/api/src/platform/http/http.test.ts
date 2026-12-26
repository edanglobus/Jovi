import { inspect } from "node:util";
import { type ApiError, pageRoutes } from "@jovi/shared";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../../app";
import { createFakeDb } from "../db";
import { AppError, conflict, notFound, rateLimited } from "../errors";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { type AppEnv, createErrorHandler, rejectAllTokens, requestContext } from "./index";

function setup({ causeCode }: { causeCode?: unknown } = {}) {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(JSON.parse(line)));
  const reporter = createFakeErrorReporter();
  const app = new Hono<AppEnv>();
  app.use(requestContext(logger, "jovi-prod"));
  app.onError(createErrorHandler(reporter));
  app.get("/ok", (c) => c.json({ ok: true }));
  app.get("/closed", () => {
    throw conflict("job_already_closed", "This job is already closed");
  });
  // B742: spec agent-os/specs/2026-12-26-1810-unreadable-answers.
  const readRow = () =>
    z
      .object({
        prices: z.record(z.string(), z.number()),
        extra: z.strictObject({ size: z.number() }),
        kind: z.enum(["Dana Ray"]),
        who: z.string().refine(() => false, "Rosa Diaz is not known"),
      })
      .parse({
        prices: { "Maria Lopez": "x" },
        extra: { size: 1, "Jose Garcia": 2 },
        kind: "other",
        who: "someone",
      });
  app.get("/unreadable", (c) => c.json(readRow()));
  app.get("/unreadable-cause", (c) => {
    try {
      return c.json(readRow());
    } catch (cause) {
      const middle = new Error("could not read the job", { cause });
      throw new Error("page failed", { cause: middle });
    }
  });
  app.get("/boom", () => {
    throw new Error("db password=hunter2 leaked in message");
  });
  // B395: spec agent-os/specs/2026-12-23-0037-offer-answer-retry ("The log (API)").
  app.get("/hidden", () => {
    const cause = Object.assign(new Error("database said no"), { code: causeCode });
    throw notFound("not_found", "Not found", cause);
  });
  // B223: spec agent-os/specs/2026-12-15-2030-upload-retry-after ("Error handler").
  app.get("/wait", () => {
    throw new AppError({
      kind: "rate_limited",
      code: "rate_limited",
      message: "Too many tries",
      retryAfterSeconds: 600,
    });
  });
  app.get("/wait-helper", () => {
    throw rateLimited("attachment_start_per_user", 42);
  });
  app.get("/no-wait", () => {
    throw rateLimited("attachment_start_per_user");
  });
  app.get("/reported", () => {
    throw new AppError({
      kind: "unavailable",
      code: "sms_unavailable",
      message: "The text could not be sent",
      reported: true,
    });
  });
  app.get("/try-again", () => {
    throw new AppError({
      kind: "unavailable",
      code: "auth_unavailable",
      message: "Sign-in could not finish. Try again",
      cause: new Error("upstream said 502 with secret body"),
      showMessage: true,
    });
  });
  return { app, lines, reporter };
}

describe("request context", () => {
  it("replaces a request id that is too long or has odd characters", async () => {
    const { app } = setup();

    const response = await app.request("/ok", {
      headers: { "x-request-id": `${"x".repeat(200)} <script>` },
    });

    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("reuses the caller's request id and returns it", async () => {
    const { app, lines } = setup();

    const response = await app.request("/ok", { headers: { "x-request-id": "abc" } });

    expect(response.headers.get("x-request-id")).toBe("abc");
    expect(lines.at(-1)).toMatchObject({ message: "request", requestId: "abc", status: 200 });
  });

  it("links logs to the Cloud Run trace", async () => {
    const { app, lines } = setup();

    await app.request("/ok", { headers: { "x-cloud-trace-context": "t123/456;o=1" } });

    expect(lines.at(-1)).toMatchObject({
      requestId: "t123",
      "logging.googleapis.com/trace": "projects/jovi-prod/traces/t123",
    });
  });

  it("logs the route pattern, never the raw URL", async () => {
    const { app, lines } = setup();

    await app.request("/ok?phone=5550001111");

    expect(JSON.stringify(lines)).not.toContain("5550001111");
  });
});

// Spec: agent-os/specs/2026-12-23-2047-links-out-of-logs. Google's own line for these is left out
// (infra/terraform/bootstrap), so ours is the only one.
describe("the request line of a link in a customer email", () => {
  it.each(pageRoutes.map((page) => [page.method.toUpperCase(), page.path] as const))(
    "Given a call to %s %s, when the API's lines are read, then there is one request line with the route pattern and no token",
    async (method, path) => {
      const token = `v1.${"aB3_-".repeat(12)}`;
      const lines: string[] = [];
      const app = createApp({
        logger: createLogger("debug", {}, (line) => lines.push(line)),
        errorReporter: createFakeErrorReporter(),
        verifyToken: rejectAllTokens,
        db: createFakeDb(() => []),
      });
      const url = path.replace("{token}", token);

      await app.request(`${url}?from=${token}`, {
        method,
        headers: { referer: `https://api.example.com${url}` },
      });

      const requestLines = lines
        .map((line) => JSON.parse(line))
        .filter((line) => /^request( rejected| failed)?$/.test(line.message));
      expect(requestLines).toHaveLength(1);
      expect(requestLines[0]).toMatchObject({ method, route: path.replace("{token}", ":token") });
      expect(lines.join("\n")).not.toContain(token.slice(3));
    },
  );
});

describe("error handler", () => {
  it("returns an expected error with its code and message", async () => {
    const { app, reporter } = setup();

    const response = await app.request("/closed");
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(409);
    expect(body.error).toMatchObject({
      code: "job_already_closed",
      message: "This job is already closed",
    });
    expect(reporter.captured).toHaveLength(0);
  });

  it('Given a plain route whose work throws a `ZodError`, when it is called, then the answer is 500 `internal_error` "Something went wrong" with no `details`, one error line is written and it is reported once', async () => {
    const { app, lines, reporter } = setup();

    const response = await app.request("/unreadable", { headers: { "x-request-id": "r9" } });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: "internal_error", message: "Something went wrong", requestId: "r9" },
    });
    // Next to the access log line, which every 5xx has.
    const errors = lines.filter((line) => line.severity === "ERROR");
    expect(errors.map((line) => line.message)).toEqual(["unexpected error", "request failed"]);
    expect(reporter.captured.map(({ context }) => context)).toEqual([
      { requestId: "r9", route: "/unreadable" },
    ]);
  });

  const NAMES = /Maria|Lopez|Jose|Garcia|Dana|Rosa|Diaz/;
  /** All an error tracker could read of an error: message, stack, own fields and causes. */
  const allOf = (error: unknown) =>
    inspect(error, { depth: Number.POSITIVE_INFINITY, showHidden: true });

  it("Given a `ZodError` with names in its keys, value list and message, when it is reported, then the reported error and its causes hold none of those texts either", async () => {
    const { app, reporter } = setup();

    await app.request("/unreadable");

    const reported = reporter.captured[0]?.error;
    expect(reported).toBeInstanceOf(Error);
    expect((reported as Error).message).toContain("prices.*");
    expect((reported as Error).message).toContain("unrecognized_keys");
    expect(allOf(reported)).not.toMatch(NAMES);
  });

  it("Given a `ZodError` as the cause of another error, when it is logged and reported, then the same holds", async () => {
    const { app, lines, reporter } = setup();

    const response = await app.request("/unreadable-cause");

    expect(response.status).toBe(500);
    expect(reporter.captured).toHaveLength(1);
    // Still says what failed, and where the data was unreadable.
    const reported = allOf(reporter.captured[0]?.error);
    for (const text of [reported, JSON.stringify(lines)]) {
      for (const part of ["page failed", "could not read the job", "prices.*"]) {
        expect(text).toContain(part);
      }
      expect(text).not.toMatch(NAMES);
    }
  });

  it("hides unexpected errors, logs them in full and reports them", async () => {
    const { app, lines, reporter } = setup();

    const response = await app.request("/boom", { headers: { "x-request-id": "r9" } });
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(500);
    expect(body.error).toEqual({
      code: "internal_error",
      message: "Something went wrong",
      requestId: "r9",
    });
    expect(lines.find((line) => line.message === "unexpected error")).toMatchObject({
      severity: "ERROR",
      requestId: "r9",
      error: { message: "db password=[redacted] leaked in message" },
    });
    expect(reporter.captured[0]?.context).toMatchObject({ requestId: "r9", route: "/boom" });
  });

  // B132: a fixed "try again" text on a 503 is shown; the cause still stays hidden and logged.
  it("given a 5xx marked showMessage, when it reaches the handler, then the answer shows its fixed message and still hides the cause", async () => {
    const { app, reporter } = setup();

    const response = await app.request("/try-again");
    const text = await response.text();

    expect(response.status).toBe(503);
    expect(JSON.parse(text).error).toMatchObject({
      code: "auth_unavailable",
      message: "Sign-in could not finish. Try again",
    });
    expect(text).not.toContain("secret body");
    expect(reporter.captured).toHaveLength(1);
  });

  it("given a 5xx already logged and reported where it happened, when it reaches the handler, then it answers hidden, writes one constant warn line and is not logged as an error or reported again", async () => {
    const { app, lines, reporter } = setup();

    const response = await app.request("/reported");
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(503);
    expect(body.error).toMatchObject({ code: "sms_unavailable", message: "Something went wrong" });
    expect(lines.filter((line) => line.severity === "ERROR")).toHaveLength(0);
    expect(lines.filter((line) => line.message === "reported error")).toEqual([
      expect.objectContaining({ severity: "WARNING", code: "sms_unavailable", route: "/reported" }),
    ]);
    expect(reporter.captured).toHaveLength(0);
  });

  it("Given an `AppError` with `retryAfterSeconds`, when it is answered, then the response has `Retry-After` with that number; without it, no `Retry-After`", async () => {
    const { app } = setup();

    const wait = await app.request("/wait");
    const helper = await app.request("/wait-helper");
    const noWait = await app.request("/no-wait");

    expect(wait.status).toBe(429);
    expect(wait.headers.get("retry-after")).toBe("600");
    expect(helper.status).toBe(429);
    expect(helper.headers.get("retry-after")).toBe("42");
    expect(noWait.status).toBe(429);
    expect(noWait.headers.get("retry-after")).toBeNull();
  });

  /** The `expected error` line of a 404 whose cause has this `code`. */
  async function expectedErrorLine(causeCode: unknown) {
    const { app, lines } = setup({ causeCode });
    await app.request("/hidden", { headers: { "x-request-id": "r9" } });
    return lines.find((line) => line.message === "expected error");
  }

  // Holds before B395 too: real codes must stay in the log.
  it.each(["42501", "57P01", "ECONNRESET"])(
    "Given an expected error whose cause has a code-shaped `code` (`%s`), when it is logged, then the line has it as `causeCode`",
    async (code) => {
      const line = await expectedErrorLine(code);

      expect(line).toMatchObject({ code: "not_found", causeCode: code });
    },
  );

  it.each([
    ["a phone", "+15551112222"],
    ["a phone with digits only", "5551112222"],
    ["an email", "maria@example.com"],
    ["a name", "Maria"],
    ["a full name", "Maria Lopez"],
    ["a sentence", "Key (phone) already exists"],
    ["an empty text", ""],
    ["a very long text", "A".repeat(41)],
    ["a number", 15551112222],
  ])(
    "Given a cause whose `code` is anything else (%s), when it is logged, then the line has no `causeCode` and the value is nowhere in it",
    async (_, code) => {
      const line = await expectedErrorLine(code);

      expect(line).toMatchObject({ code: "not_found", requestId: "r9" });
      expect(line).not.toHaveProperty("causeCode");
      // Every text holds the empty one.
      if (code !== "") expect(JSON.stringify(line)).not.toContain(String(code));
    },
  );
});
