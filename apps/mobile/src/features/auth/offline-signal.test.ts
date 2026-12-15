// Spec: agent-os/specs/2026-12-15-0715-offline-moves (F15: the app is offline when the last API
// call found no network, and online again at the next answer from the API)
import { describe, expect, it } from "vitest";
import { createOfflineSignal } from "./offline-signal";

const offline = {
  ok: false as const,
  status: 503,
  error: { code: "service_unavailable", message: "offline" },
};
const failed = {
  ok: false as const,
  status: 500,
  error: { code: "internal_error", message: "boom" },
};
const answered = { ok: true as const, value: {} };

describe("offline signal", () => {
  it("Given the last API call found no network, when any tab shows, then the app is offline", () => {
    const signal = createOfflineSignal();

    signal.seen(offline);

    expect(signal.offline()).toBe(true);
  });

  it("Given no API call yet, when the tabs show, then the app is not offline", () => {
    const signal = createOfflineSignal();

    const now = signal.offline();

    expect(now).toBe(false);
  });

  it.each([
    ["a good answer", answered],
    ["an error from the API", failed],
  ])(
    "Given an answer from the API after being offline (%s), when the tabs show, then the app is online again",
    (_, answer) => {
      const signal = createOfflineSignal();
      signal.seen(offline);

      signal.seen(answer);

      expect(signal.offline()).toBe(false);
    },
  );

  it("Given a listener, when the app goes offline and back, then it is told each change once", () => {
    const signal = createOfflineSignal();
    const seen: boolean[] = [];
    const stop = signal.subscribe((now) => seen.push(now));

    signal.seen(offline);
    signal.seen(offline);
    signal.seen(answered);
    stop();
    signal.seen(offline);

    expect(seen).toEqual([true, false]);
  });
});
