// Spec: agent-os/specs/2026-12-14-2359-web-live-board (Live changes, Poll fallback). The pure
// rules behind the live dashboard: poll interval, when an event asks, when a status change asks.
import { describe, expect, it } from "vitest";
import { onJobChange, onLiveStatus, pollEvery } from "./live";

const shown = { visible: true, errorCode: null };

describe("live dashboard poll interval", () => {
  it("Given the watch is connecting or down and the tab visible, when time passes, then the board is asked every 4 s", () => {
    const connecting = pollEvery({ ...shown, status: "connecting" });
    const down = pollEvery({ ...shown, status: "down" });

    expect(connecting).toBe(4000);
    expect(down).toBe(4000);
  });

  it("Given the watch is live and the tab visible, when time passes with no event, then the board is asked every 60 s, not every 4 s", () => {
    const every = pollEvery({ ...shown, status: "live" });

    expect(every).toBe(60_000);
  });

  it("Given the tab is hidden, when time passes, then the board is not asked (live or not)", () => {
    const hidden = (["live", "connecting", "down"] as const).map((status) =>
      pollEvery({ visible: false, errorCode: null, status }),
    );

    expect(hidden).toEqual([false, false, false]);
  });

  it("Given the board answered 403 or 404, when time passes, then the board is not asked", () => {
    const lost = ["permission_denied", "no_business", "not_found"].map((errorCode) =>
      pollEvery({ visible: true, errorCode, status: "live" }),
    );

    expect(lost).toEqual([false, false, false]);
  });
});

describe("live dashboard job change", () => {
  it("Given the watch is live and the tab visible, when a job of the business changes, then the board is asked again at once", () => {
    const ask = onJobChange({ ...shown, now: 10_000, lastAskAt: null, pendingAt: null });

    expect(ask).toEqual({ ask: "now" });
  });

  it("Given the board was just asked for an event, when 4 more events come within 1 second, then the board is asked once more at the end of that second, not 4 times", () => {
    const first = onJobChange({ ...shown, now: 10_200, lastAskAt: 10_000, pendingAt: null });
    const more = [10_400, 10_600, 10_800].map((now) =>
      onJobChange({ ...shown, now, lastAskAt: 10_000, pendingAt: 11_000 }),
    );

    expect(first).toEqual({ ask: "at", at: 11_000 });
    expect(more).toEqual([{ ask: "no" }, { ask: "no" }, { ask: "no" }]);
  });

  it("Given the last ask was more than 1 second ago, when a job changes, then the board is asked at once", () => {
    const ask = onJobChange({ ...shown, now: 11_500, lastAskAt: 10_000, pendingAt: null });

    expect(ask).toEqual({ ask: "now" });
  });

  it("Given the tab is hidden, when a job changes, then the board is not asked until the tab is visible", () => {
    const ask = onJobChange({
      visible: false,
      errorCode: null,
      now: 10_000,
      lastAskAt: null,
      pendingAt: null,
    });

    expect(ask).toEqual({ ask: "when_visible" });
  });

  it("Given the board answered 403 or 404, when a job changes, then the board is not asked", () => {
    const asks = ["permission_denied", "no_business", "not_found"].map((errorCode) =>
      onJobChange({ visible: true, errorCode, now: 10_000, lastAskAt: null, pendingAt: null }),
    );

    expect(asks).toEqual([{ ask: "no" }, { ask: "no" }, { ask: "no" }]);
  });
});

describe("live dashboard status change", () => {
  it("Given the watch was connecting or down, when it becomes live, then the board is asked once at once", () => {
    const fromConnecting = onLiveStatus("connecting", "live");
    const fromDown = onLiveStatus("down", "live");

    expect(fromConnecting).toBe(true);
    expect(fromDown).toBe(true);
  });

  it("Given the watch is live, when it goes down or stays live, then no extra ask is made (the 4 s poll takes over)", () => {
    const goesDown = onLiveStatus("live", "down");
    const staysLive = onLiveStatus("live", "live");
    const connects = onLiveStatus("down", "connecting");

    expect([goesDown, staysLive, connects]).toEqual([false, false, false]);
  });
});
