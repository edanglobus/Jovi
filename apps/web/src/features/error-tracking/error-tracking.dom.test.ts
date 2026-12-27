// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-1430-error-tracking (Web). Real Sentry on a stubbed fetch: no network.
import type { ApiFailure } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// First load is slow: here, not in the first test's time (B362).
import "./sentry";

const ON = {
  EXPO_PUBLIC_APP_ENV: "dev",
  EXPO_PUBLIC_SENTRY_DSN: "https://publickey@o1.ingest.us.sentry.io/42",
} as const;

const fetch = vi.fn<typeof globalThis.fetch>();
const sent = () =>
  fetch.mock.calls.map(([, init]) => {
    const body = init?.body;
    return typeof body === "string" ? body : new TextDecoder().decode(body as Uint8Array);
  });
const reports = () => sent().map((one) => JSON.parse(one.split("\n")[2] ?? "null"));
const arrive = (n: number) => vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(n));
/** Long enough for a report to go out, if one did. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const happen = (type: string, fields: object) =>
  window.dispatchEvent(Object.assign(new Event(type), fields));

/** A page of its own: the feature keeps one state per page, and the window keeps its listeners. */
let leave = new AbortController();
const newPage = () => import("./index");

beforeEach(() => {
  vi.resetModules();
  fetch.mockReset().mockImplementation(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  leave = new AbortController();
  const listen = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((type: string, listener: unknown) =>
    listen(type, listener as EventListener, { signal: leave.signal }),
  );
});
afterEach(() => {
  leave.abort();
  vi.restoreAllMocks();
  vi.doUnmock("./sentry");
  vi.unstubAllGlobals();
});

describe("error tracking on the web", () => {
  it("W1. Given no DSN, when the web starts, then Sentry's code is never loaded and an error is dropped", async () => {
    const load = vi.fn(() => ({ createSentry: () => () => undefined }));
    vi.doMock("./sentry", load);
    const { reportError, startErrorTracking } = await newPage();

    await startErrorTracking({ EXPO_PUBLIC_APP_ENV: "local" });
    reportError(new Error("x"));
    await settle();

    expect(load).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["an uncaught error", "error", "error"],
    ["an unhandled promise", "unhandledrejection", "reason"],
  ])(
    "W2. Given a DSN, when %s happens, then one cleaned report goes out with `app` = `web`",
    async (_, type, field) => {
      const { startErrorTracking } = await newPage();
      await startErrorTracking(ON);

      happen(type, { [field]: new TypeError('no "Dana Levi" for dana@example.com') });
      await arrive(1);

      expect(reports()[0]).toMatchObject({
        environment: "dev",
        tags: { app: "web" },
        exception: { values: [{ type: "TypeError", value: "no * for [email]" }] },
        sdk: { settings: { infer_ip: "never" } },
      });
      expect(sent()[0]).not.toMatch(/Dana|dana@|localhost|userAgent/i);
    },
  );

  it("W2. Given no network or a browser extension, when an error happens, then nothing is sent", async () => {
    const { reportError, startErrorTracking } = await newPage();
    await startErrorTracking(ON);

    reportError(new TypeError("Failed to fetch"));
    reportError(
      Object.assign(new Error("theirs"), {
        stack: "Error: theirs\n    at run (chrome-extension://abc/inject.js:1:2)",
      }),
    );
    happen("error", { error: null });
    await settle();

    expect(fetch).not.toHaveBeenCalled();
  });

  it("W3. Given an error before Sentry's code has loaded, then it is sent once it has", async () => {
    const { reportError, startErrorTracking } = await newPage();

    const started = startErrorTracking(ON);
    reportError(new Error("early"));
    expect(fetch).not.toHaveBeenCalled();
    await started;
    await arrive(1);

    expect(reports()[0].exception.values[0].value).toBe("early");
  });

  it("W4. Given a failed query or save, when it is an answer of the API, then it is not reported; when it is anything else, it is", async () => {
    // The same copy of the shared code as the new page's.
    const { ApiFailure: Failure } = (await import("@jovi/shared")) as {
      ApiFailure: typeof ApiFailure;
    };
    const { startErrorTracking } = await newPage();
    const { createQueryClient } = await import("../../query-client");
    await startErrorTracking(ON);
    const client = createQueryClient();
    const read = (error: Error) =>
      client
        .query({ queryKey: [error.message], retry: false, queryFn: () => Promise.reject(error) })
        .catch(() => undefined);
    const save = (error: Error) =>
      client
        .getMutationCache()
        .build(client, { mutationFn: () => Promise.reject(error) })
        .execute(undefined)
        .catch(() => undefined);

    await read(new Failure("internal_error"));
    await save(new Failure("conflict"));
    await read(new TypeError("a bug in a read"));
    await save(new TypeError("a bug in a save"));
    await arrive(2);
    await settle();

    expect(reports().map((one) => one.exception.values[0].value)).toEqual([
      "a bug in a read",
      "a bug in a save",
    ]);
  });

  it("W5. Given Sentry's code can't load, then the app goes on and nothing is thrown", async () => {
    vi.doMock("./sentry", () => {
      throw new Error("no file");
    });
    const { reportError, startErrorTracking } = await newPage();

    await expect(startErrorTracking(ON)).resolves.toBeUndefined();
    expect(() => reportError(new Error("x"))).not.toThrow();
  });
});
