// Spec: agent-os/specs/2026-12-27-1430-error-tracking (What may leave).
import { describe, expect, it } from "vitest";
import {
  cleanReport,
  cleanReportText,
  createReportLimit,
  type ErrorReport,
  isReportNoise,
} from "./error-report";

const report = (value: string, more: Partial<ErrorReport> = {}): ErrorReport => ({
  exception: { values: [{ type: "TypeError", value }] },
  ...more,
});
const filenameOf = (filename: string) =>
  cleanReport(
    report("x", { exception: { values: [{ stacktrace: { frames: [{ filename }] } }] } }),
    "web",
  ).exception?.values?.[0]?.stacktrace?.frames?.[0]?.filename;

describe("what may leave", () => {
  it("R1. Given a report with a user, a request, cookies, breadcrumbs, extra, a server name and variables of a step, when it is cleaned, then none of them is in it, and the error's name, message, steps, environment and release are", () => {
    const secret = "Dana Levi";
    const cleaned = cleanReport(
      {
        event_id: "e1",
        timestamp: 5,
        environment: "dev",
        release: "abc1234",
        user: { id: secret },
        request: { url: secret, cookies: { a: secret } },
        breadcrumbs: [{ message: secret }],
        extra: { a: secret },
        server_name: secret,
        message: secret,
        contexts: {
          os: { name: "iOS", version: "26.1", kernel: secret },
          device: { model: "iPhone17,1", name: secret },
          app: { app_version: "1.0.0", app_build: "7", view_names: [secret] },
          state: { all: secret },
        },
        exception: {
          values: [
            {
              type: "TypeError",
              value: "x is not a function",
              mechanism: { type: "generic", handled: false, data: { a: secret } },
              stacktrace: {
                frames: [
                  {
                    filename: "/app/dist/server.js",
                    function: "closeJob",
                    lineno: 3,
                    colno: 4,
                    in_app: true,
                    vars: { a: secret },
                    context_line: secret,
                  },
                ],
              },
            },
          ],
        },
      } as unknown as ErrorReport,
      "api",
    );

    expect(JSON.stringify(cleaned)).not.toContain(secret);
    expect(cleaned).toEqual({
      event_id: "e1",
      timestamp: 5,
      environment: "dev",
      release: "abc1234",
      tags: { app: "api" },
      contexts: {
        os: { name: "iOS", version: "26.1" },
        device: { model: "iPhone17,1" },
        app: { app_version: "1.0.0", app_build: "7" },
      },
      exception: {
        values: [
          {
            type: "TypeError",
            value: "x is not a function",
            mechanism: { type: "generic", handled: false },
            stacktrace: {
              frames: [
                {
                  filename: "/app/dist/server.js",
                  function: "closeJob",
                  lineno: 3,
                  colno: 4,
                  in_app: true,
                },
              ],
            },
          },
        ],
      },
    });
  });

  it.each([
    ["mail dana.levi@example.com failed", "mail [email] failed"],
    ["call +1 (512) 555-0147 failed", "call [phone] failed"],
    ["GET https://dev.servlex.app/e/abc?x=1 failed", "GET [link] failed"],
    ["job 0199a1b2-1111-7222-8333-abcdefabcdef is gone", "job [id] is gone"],
    ["bad token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln", "bad token [id]"],
  ])("R2. Given the message `%s`, when it is cleaned, then it is `%s`", (text, expected) => {
    expect(cleanReportText(text)).toBe(expected);
  });

  it.each([
    ["Cannot read properties of undefined (reading 'total')", undefined],
    ['column "customer_id" does not exist', undefined],
    [
      'invalid input syntax for type integer: "Dana Levi"',
      "invalid input syntax for type integer: *",
    ],
    ["no tech named 'Dana Levi'", "no tech named *"],
    ["no tech named “Dana Levi”", "no tech named *"],
    [`Unexpected token 'D', "{"name":"Dana Levi","a":1" is not valid JSON`, "Unexpected token *"],
    [`Unexpected token 'D', ..."name":Dana Levi"... is not valid JSON`, "Unexpected token *"],
    [`JSON Parse error: Unexpected identifier "Dana"`, "JSON Parse error: Unexpected identifier *"],
    [`broken text "name": "Dana Levi`, `broken text "name": *`],
    ["can't read it, isn't there", undefined],
  ])(
    "R3. Given a message that quotes data (`%s`), when it is cleaned, then the quote is `*`; a quoted field name stays",
    (text, expected) => {
      expect(cleanReportText(text)).toBe(expected ?? text);
    },
  );

  it("R3. Given a very long message, when it is cleaned, then it is cut", () => {
    expect(cleanReportText("word ".repeat(1000)).length).toBeLessThanOrEqual(300);
  });

  it.each([
    ["https://dev.servlex.app/join#t=secret", "https://dev.servlex.app"],
    ["https://dev.servlex.app/e/secret?a=1", "https://dev.servlex.app"],
    [
      "https://dev.servlex.app/assets/jobs-Ab1.js?v=2",
      "https://dev.servlex.app/assets/jobs-Ab1.js",
    ],
    ["app:///main.jsbundle", "app:///main.jsbundle"],
    ["/app/dist/server.js", "/app/dist/server.js"],
  ])("R4. Given a step in `%s`, when it is cleaned, then `%s` is left", (from, to) => {
    expect(filenameOf(from)).toBe(to);
  });

  it("R5. Given tags, when they are cleaned, then only the known names with a code-like value stay", () => {
    const tags = {
      requestId: "r-1",
      route: "/v1/jobs/:id/close",
      kind: "uncaught exception",
      reason: "Dana Levi",
      customer: "dana",
      businessId: "0199a1b2-1111-7222-8333-abcdefabcdef",
      userId: "dana@example.com",
      app: "other",
    };
    expect(cleanReport(report("x", { tags }), "api").tags).toEqual({
      app: "api",
      requestId: "r-1",
      route: "/v1/jobs/:id/close",
      businessId: "0199a1b2-1111-7222-8333-abcdefabcdef",
    });
  });

  it("R5. Given an error name that is not a name, when it is cleaned, then it is `Error`", () => {
    const odd = { exception: { values: [{ type: "Dana Levi", value: "x" }] } };
    expect(cleanReport(odd, "web").exception?.values?.[0]?.type).toBe("Error");
  });
});

describe("noise", () => {
  const named = (name: string, message: string) => Object.assign(new Error(message), { name });

  it.each([
    ["Chrome with no network", named("TypeError", "Failed to fetch")],
    ["Safari with no network", named("TypeError", "Load failed")],
    [
      "Firefox with no network",
      named("TypeError", "NetworkError when attempting to fetch resource."),
    ],
    ["the phone with no network", named("TypeError", "Network request failed")],
    ["no answer in time", named("NoAnswerInTime", "x")],
    ["a stopped request", named("AbortError", "The operation was aborted.")],
    [
      "ResizeObserver",
      named("Error", "ResizeObserver loop completed with undelivered notifications."),
    ],
    ["a page file that is gone", named("PageLoadError", "A page's file could not load")],
    [
      "a page file that is gone, as Chrome says it",
      named("TypeError", "Failed to fetch dynamically imported module: https://a/b.js"),
    ],
  ])("R6. Given %s, when asked, then it is noise", (_, error) => {
    expect(isReportNoise(error)).toBe(true);
  });

  it.each([
    ["a bug", new TypeError("x is not a function")],
    ["a text", "Failed"],
    ["nothing", undefined],
  ])("R6. Given %s, when asked, then it is not noise", (_, error) => {
    expect(isReportNoise(error)).toBe(false);
  });
});

describe("limit", () => {
  const MINUTE = 60_000;

  it("R7. Given the same error again within 5 minutes, then it is not sent; after 5 minutes it is; another error is sent at once", () => {
    let now = 0;
    const mayLeave = createReportLimit({ perHour: 100, now: () => now });

    expect(mayLeave(report("a"))).toBe(true);
    now = 5 * MINUTE - 1;
    expect(mayLeave(report("a"))).toBe(false);
    expect(mayLeave(report("b"))).toBe(true);
    expect(mayLeave(report("a", { tags: { route: "/other" } }))).toBe(true);
    now = 5 * MINUTE;
    expect(mayLeave(report("a"))).toBe(true);
  });

  it("R8. Given more different errors than the limit in an hour, then the rest is not sent until the hour is over", () => {
    let now = 0;
    const mayLeave = createReportLimit({ perHour: 2, now: () => now });

    expect(["a", "b", "c"].map((one) => mayLeave(report(one)))).toEqual([true, true, false]);
    now = 60 * MINUTE;
    expect(mayLeave(report("c"))).toBe(true);
  });
});
