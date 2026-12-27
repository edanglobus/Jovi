// Spec: agent-os/specs/2026-12-27-1430-error-tracking (API). On a stubbed fetch: no network.
import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../../platform/logger";
import { createErrorTracker } from "./index";

const DSN = "https://publickey@o1.ingest.us.sentry.io/42";

function setUp(answer: () => Promise<Response> = async () => new Response("{}")) {
  const fetch = vi.fn<typeof globalThis.fetch>(answer);
  const lines: string[] = [];
  const logger = createLogger("warn", {}, (line) => lines.push(line));
  const tracker = createErrorTracker({ SENTRY_DSN: DSN, APP_ENV: "dev" }, { logger, fetch });
  const sent = () => fetch.mock.calls.map(([, init]) => String(init?.body));
  /** The report itself: the third line of what is sent. */
  const report = (n = 0) => JSON.parse(sent()[n]?.split("\n")[2] ?? "null");
  return { fetch, tracker, sent, report, lines };
}

describe("error tracking", () => {
  it("A1. Given no `SENTRY_DSN`, when an error is captured, then nothing is sent", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const tracker = createErrorTracker(
      { SENTRY_DSN: undefined, APP_ENV: "local" },
      { logger: createLogger("fatal"), fetch },
    );

    tracker.capture(new Error("x"), {});
    await tracker.flush();

    expect(fetch).not.toHaveBeenCalled();
  });

  it("A2. Given a `SENTRY_DSN`, when an unexpected error is captured, then one report goes to the DSN's host with the environment, `app` = `api`, `requestId` and `route`", async () => {
    const { fetch, tracker, report } = setUp();

    tracker.capture(new TypeError("x is not a function"), {
      requestId: "r-1",
      route: "/v1/jobs/:id",
    });
    await tracker.flush();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new URL(String(fetch.mock.calls[0]?.[0])).origin).toBe("https://o1.ingest.us.sentry.io");
    expect(report()).toMatchObject({
      environment: "dev",
      tags: { app: "api", requestId: "r-1", route: "/v1/jobs/:id" },
      exception: { values: [{ type: "TypeError", value: "x is not a function" }] },
    });
    const steps = report().exception.values[0].stacktrace.frames;
    expect(steps.at(-1).filename).toContain("sentry.test.ts");
  });

  it("A2. Given two errors, when both are sent, then the second has none of the first one's tags", async () => {
    const { tracker, report } = setUp();

    tracker.capture(new Error("a"), { requestId: "r-1" });
    tracker.capture(new Error("b"), {});
    await tracker.flush();

    expect(report(1).tags).toEqual({ app: "api" });
  });

  it("A3. Given an error whose message holds a name in quotes, an email and a phone, when it is sent, then the bytes on the wire hold none of them", async () => {
    const { tracker, sent } = setUp();
    const cause = new Error('no customer "Dana Levi"');

    tracker.capture(
      Object.assign(new Error("dana@example.com or +1 512 555 0147", { cause }), {
        detail: "Key (name)=(Dana Levi)",
      }),
      { customerName: "Dana Levi", reason: "Dana Levi" },
    );
    await tracker.flush();

    expect(sent()).toHaveLength(1);
    expect(sent()[0]).not.toMatch(/Dana|dana@|555/);
  });

  it.each([
    ["is down", async () => Promise.reject(new TypeError("fetch failed"))],
    ["refuses", async () => new Response("no", { status: 429 })],
  ])(
    "A4. Given Sentry %s, when an error is captured, then nothing is thrown and the log says it was not sent",
    async (_, answer) => {
      const { fetch, tracker, lines } = setUp(answer);

      expect(() => tracker.capture(new Error("x"), {})).not.toThrow();
      await expect(tracker.flush()).resolves.toBeUndefined();
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(lines.join()).toContain("error report not sent");
    },
  );

  it("A5. Given an open report, when flushed, then it waits for it, and at most 2 seconds", async () => {
    let finish: () => void = () => undefined;
    const quick = setUp(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(new Response("{}"));
        }),
    );
    quick.tracker.capture(new Error("x"), {});
    let isDone = false;
    const wait = quick.tracker.flush().then(() => {
      isDone = true;
    });
    await vi.waitFor(() => expect(quick.fetch).toHaveBeenCalled());
    expect(isDone).toBe(false);
    finish();
    await wait;

    const stuck = setUp(() => new Promise(() => undefined));
    stuck.tracker.capture(new Error("x"), {});
    const start = Date.now();
    await stuck.tracker.flush();
    expect(Date.now() - start).toBeLessThan(2500);
    expect(stuck.lines.join()).toContain("error report not sent");
    expect(quick.lines).toEqual([]);
  });

  it.each([
    "vendor refused\nDana Levi lives at 12 Main St Austin",
    '{"a":\nat Dana Levi 12 is not JSON',
    "bad\n    at Dana (/Levi/Austin:1:2)",
  ])(
    "A3. Given a message of more lines (%j), when it is sent, then its steps hold none of it",
    async (text) => {
      const { tracker, sent, report } = setUp();

      tracker.capture(new Error(text), {});
      await tracker.flush();

      const steps = JSON.stringify(report().exception.values[0].stacktrace);
      expect(steps).toContain("sentry.test.ts");
      expect(steps).not.toMatch(/Dana|Levi|Austin/);
      expect(sent()).toHaveLength(1);
    },
  );

  it.each(["Dana Levi", { name: "Dana Levi" }, undefined])(
    "A6. Given a thrown text or object (%o), when it is sent, then its content is not in the report",
    async (thrown) => {
      const { tracker, sent } = setUp();

      tracker.capture(thrown, {});
      await tracker.flush();

      expect(sent()).toHaveLength(1);
      expect(sent()[0]).not.toContain("Dana");
    },
  );

  it("R7. Given the same error twice, when captured, then it is sent once", async () => {
    const { fetch, tracker } = setUp();

    for (const _ of [1, 2]) tracker.capture(new Error("x"), {});
    await tracker.flush();

    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
