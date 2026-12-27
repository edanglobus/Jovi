// Spec: agent-os/specs/2026-12-27-1430-error-tracking (Phone). Sentry itself is a stand-in (vitest.setup.ts).
import * as Sentry from "@sentry/react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Mount = typeof import("../../../testing/fake-react").mount;
const phone = vi.hoisted(() => ({
  config: {} as Record<string, string>,
  mount: undefined as Mount | undefined,
}));
// `resetModules` keeps this stand-in, so its own `mount` is kept with it.
vi.mock("react", async () => {
  const fake = await import("../../../testing/fake-react");
  phone.mount = fake.mount;
  return fake.react;
});
vi.mock("../../config", () => phone);

type Env = Record<string, string>;
const init = vi.mocked(Sentry.init);
const capture = vi.mocked(Sentry.captureException);
const DSN = "https://publickey@o1.ingest.us.sentry.io/42";
type Fs = { readFileSync(path: URL, encoding: "utf8"): string };
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(name: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");

/** The feature as the app has it after a start: it keeps one state per run. */
async function started(config: Record<string, string>) {
  phone.config = { EXPO_PUBLIC_APP_ENV: "dev", ...config };
  const feature = await import("./index");
  feature.startErrorTracking();
  return feature;
}
const options = () => init.mock.calls[0]?.[0];

beforeEach(() => {
  vi.resetModules();
  init.mockReset();
  capture.mockReset();
});

describe("error tracking on the phone", () => {
  it("P1. Given no DSN, when the app starts, then Sentry is not started", async () => {
    const { reportError } = await started({});
    reportError(new Error("x"));

    expect(init).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it("P2. Given a DSN, when the app starts, then Sentry starts with the environment and with breadcrumbs, screenshots, network capture, tracing, sessions and personal data off", async () => {
    await started({ EXPO_PUBLIC_SENTRY_DSN: DSN });

    expect(init).toHaveBeenCalledTimes(1);
    expect(options()).toMatchObject({
      dsn: DSN,
      environment: "dev",
      sendDefaultPii: false,
      maxBreadcrumbs: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableCaptureFailedRequests: false,
      enableUserInteractionTracing: false,
      enableAutoPerformanceTracing: false,
      enableAutoSessionTracking: false,
    });
    expect(options()).not.toHaveProperty("tracesSampleRate");
    expect(options()?.beforeBreadcrumb?.({ message: "x" }, {})).toBeNull();
  });

  it("P2. Given Sentry's own handler caught an error, when it is about to leave, then it is cleaned, once, and no network is dropped", async () => {
    await started({ EXPO_PUBLIC_SENTRY_DSN: DSN });
    const leaves = (error: Error) =>
      options()?.beforeSend?.(
        {
          type: undefined,
          user: { ip_address: "1.2.3.4" },
          exception: { values: [{ type: error.name, value: error.message }] },
        },
        { originalException: error },
      );

    expect(leaves(new TypeError('no "Dana Levi"'))).toEqual({
      tags: { app: "phone" },
      exception: { values: [{ type: "TypeError", value: "no *" }] },
    });
    expect(leaves(new TypeError('no "Dana Levi"'))).toBeNull();
    expect(leaves(new TypeError("Network request failed"))).toBeNull();
  });

  it("P2. Given Sentry's own handler caught a thrown text, when it is about to leave, then the text is not in it", async () => {
    await started({ EXPO_PUBLIC_SENTRY_DSN: DSN });
    const left = options()?.beforeSend?.(
      { type: undefined, exception: { values: [{ type: "Error", value: "Dana Levi" }] } },
      { originalException: "Dana Levi" },
    );
    expect(left).toMatchObject({ tags: { app: "phone" } });
    expect(JSON.stringify(left)).not.toContain("Dana");
  });

  it("P3. Given a screen crashes, when the error page shows, then the error is reported once", async () => {
    const { useCrashReport } = await started({ EXPO_PUBLIC_SENTRY_DSN: DSN });
    const crash = new TypeError("x is not a function");

    vi.useFakeTimers();
    const page = await phone.mount?.(() => useCrashReport(crash));
    page?.render();
    vi.useRealTimers();

    expect(capture.mock.calls).toEqual([[crash]]);
    expect(read("../../app/_layout.tsx")).toMatch(
      /function ErrorBoundary\(\{ error, retry \}[^\n]*\n\s*useCrashReport\(error\);/,
    );
  });

  it("P4. Given a failed query, when it is an answer of the API, then it is not reported; when it is anything else, it is", async () => {
    const { reportError } = await started({ EXPO_PUBLIC_SENTRY_DSN: DSN });
    // The same copy of the shared code as the feature's.
    const shared = await import("@jovi/shared");
    const bug = new TypeError("a bug in a read");

    reportError(new shared.ApiFailure("internal_error"));
    reportError(new TypeError("Network request failed"));
    reportError(bug);

    expect(capture.mock.calls).toEqual([[bug]]);
    const provider = read("../shell/components/QueryProvider.tsx");
    expect(provider).toContain("new QueryCache({ onError: reportError })");
    expect(provider).toContain("new MutationCache({ onError: reportError })");
  });

  it("P5. Given Sentry throws, when it starts or an error is reported, then the app goes on", async () => {
    capture.mockImplementation(() => {
      throw new Error("Sentry is broken");
    });
    const { reportError } = await started({ EXPO_PUBLIC_SENTRY_DSN: DSN });
    expect(() => reportError(new Error("x"))).not.toThrow();
    expect(capture).toHaveBeenCalled();

    vi.resetModules();
    init.mockImplementation(() => {
      throw new Error("Sentry is broken");
    });
    await expect(started({ EXPO_PUBLIC_SENTRY_DSN: DSN })).resolves.toBeDefined();
  });

  it("P6. Given `eas.json`, then every build goes on when the upload to Sentry fails", () => {
    const { build } = JSON.parse(read("../../../eas.json")) as {
      build: Record<string, { extends?: string; env?: Env; android?: { env?: Env } }>;
    };
    for (const [name, { extends: from, env }] of Object.entries(build)) {
      const all = { ...(from ? build[from]?.env : {}), ...env };
      expect(all.SENTRY_ALLOW_FAILURE, name).toBe("true");
    }
    // Android's part of Sentry does not know that switch, so it uploads nothing.
    for (const name of ["base", "production"]) {
      expect(build[name]?.android?.env?.SENTRY_DISABLE_AUTO_UPLOAD, name).toBe("true");
    }
  });
});
