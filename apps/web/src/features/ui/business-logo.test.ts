// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Uploads": a logo sent by a caller
// that can stop it too, as Set up does.
import { startBusinessLogo } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendBusinessLogo } from "./business-logo";

const call = vi.hoisted(() => vi.fn());
vi.mock("../../api", () => ({ getApi: () => ({ call }) }));
vi.mock("../auth", () => ({ getWebAuth: () => ({ sessionRun: { current: () => 1 } }) }));

const BUSINESS = "0193b6a0-7c00-7000-8000-0000000000b1";
const LINK = "https://storage.example.invalid/upload/logo";
/** 80,000 bytes: 35 s and 10 s more. */
const FILE = new File([new Uint8Array(80_000)], "logo.png", { type: "image/png" });
const LIMIT_MS = 45_000;

beforeEach(() => {
  vi.useFakeTimers();
  call.mockReset().mockResolvedValue({ ok: true, value: { upload: { url: LINK } } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Sends the logo; its PUT hangs until its signal stops it, as in a browser. */
function send(signal: AbortSignal) {
  const sent = { end: null as unknown, put: undefined as AbortSignal | undefined };
  vi.stubGlobal("fetch", (_url: string, init: { signal: AbortSignal }) => {
    sent.put = init.signal;
    return new Promise((_, reject) => {
      const stop = () => reject(new DOMException("Stopped", "AbortError"));
      if (init.signal.aborted) stop();
      init.signal.addEventListener("abort", stop);
    });
  });
  void sendBusinessLogo(BUSINESS, FILE, { signal }).then((end) => {
    sent.end = end;
  });
  return sent;
}

const routesCalled = () => call.mock.calls.map(([route]) => route);

describe("a logo whose caller can stop it (B696)", () => {
  it("Given the caller never stops it, when the limit is over, then the request is stopped", async () => {
    const sent = send(new AbortController().signal);

    await vi.advanceTimersByTimeAsync(LIMIT_MS - 1);
    expect(sent.put?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(sent.put?.aborted).toBe(true);
    expect(sent.end).toEqual({ kind: "failed" });
    expect(routesCalled()).toEqual([startBusinessLogo]);
  });

  it("Given the caller stops it before the limit, or before the upload starts, then the request is stopped at once and never finished", async () => {
    const late = new AbortController();
    const onItsWay = send(late.signal);
    await vi.advanceTimersByTimeAsync(1000);
    late.abort();
    await vi.advanceTimersByTimeAsync(0);
    const notStarted = send(AbortSignal.abort());
    await vi.advanceTimersByTimeAsync(0);

    for (const sent of [onItsWay, notStarted]) {
      expect(sent.put?.aborted).toBe(true);
      expect(sent.end).toEqual({ kind: "failed" });
    }
    expect(routesCalled()).toEqual([startBusinessLogo, startBusinessLogo]);
  });
});
