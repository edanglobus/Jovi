// Spec: agent-os/specs/2026-12-14-2359-web-live-board (Subscribe, Live changes, Poll fallback).
// The dashboard hook with a fake LiveJobs (from getWebAuth) and fake board calls; fake timers
// stand in for time. "Asked" counts calls to /v1/board (readBoard) and /v1/balances.
import type { BusinessActions } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { balance, busyBoard } from "../../../../test/board.fake";
import { createFakeLiveJobs } from "../../../../test/live-jobs.fake";
import { ApiFailure } from "../../../api-failure";
import { readBalances, readBoard } from "../api";
import { useDashboard } from "./use-dashboard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER_A: BusinessActions = { [A]: ["job.create", "job.view_all"] };

// The session and the LiveJobs port the dashboard reads from the auth feature's door.
const session = vi.hoisted(() => {
  let businesses: Record<string, readonly string[]> = {};
  const listeners = new Set<() => void>();
  return {
    liveJobs: undefined as unknown,
    get: () => businesses,
    set(next: Record<string, readonly string[]>) {
      businesses = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});

vi.mock("../../auth", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useBusinesses: () => useSyncExternalStore(session.subscribe, session.get),
    getWebAuth: () => ({ liveJobs: session.liveJobs }),
  };
});

vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  readBoard: vi.fn(),
  readBalances: vi.fn(),
}));

const boardAsked = () => vi.mocked(readBoard).mock.calls.length;
const balancesAsked = () => vi.mocked(readBalances).mock.calls.length;

let visibility: DocumentVisibilityState = "visible";
let host: HTMLElement;
let root: Root;
let mounted = false;
let latest: ReturnType<typeof useDashboard> | undefined;

function Probe() {
  latest = useDashboard();
  return null;
}

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function mount(businesses: BusinessActions, initial: "connecting" | "live" | "down") {
  const live = createFakeLiveJobs(initial);
  session.liveJobs = live.liveJobs;
  session.set(businesses as Record<string, readonly string[]>);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  );
  mounted = true;
  await wait(0);
  return live;
}

/** Mounted, the watch went live, and the counts start from zero. */
async function mountLive(businesses: BusinessActions = OWNER_A) {
  const live = await mount(businesses, "connecting");
  act(() => live.setStatus("live"));
  await wait(0);
  vi.mocked(readBoard).mockClear();
  vi.mocked(readBalances).mockClear();
  return live;
}

async function setVisible(visible: boolean) {
  visibility = visible ? "visible" : "hidden";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  });
  await wait(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  vi.mocked(readBoard).mockReset();
  vi.mocked(readBoard).mockResolvedValue(busyBoard());
  vi.mocked(readBalances).mockReset();
  vi.mocked(readBalances).mockResolvedValue([balance(4200)]);
  latest = undefined;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  mounted = false;
});

afterEach(() => {
  if (mounted) act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("live dashboard subscribe", () => {
  it("Given the dashboard shows business A, when it mounts, then it watches job changes of business A only", async () => {
    const businesses: BusinessActions = { ...OWNER_A, [B]: ["job.accept"] };

    const live = await mount(businesses, "connecting");

    expect(live.watches.map((watch) => watch.businessId)).toEqual([A]);
  });

  it("Given the dashboard is watching, when the person leaves the dashboard, then the watch stops", async () => {
    const live = await mount(OWNER_A, "live");

    act(() => root.unmount());
    mounted = false;

    expect(live.watches).toHaveLength(1);
    expect(live.watches[0]?.stopped).toBe(true);
  });

  it("Given the dashboard is watching, when the person logs out, then the watch stops and no new one starts", async () => {
    const live = await mount(OWNER_A, "live");

    act(() => session.set({}));
    await wait(0);

    expect(live.watches).toHaveLength(1);
    expect(live.watches[0]?.stopped).toBe(true);
    expect(live.open()).toHaveLength(0);
  });

  it("Given no business giving `job.view_all`, when the dashboard shows, then nothing is watched", async () => {
    const businesses: BusinessActions = { [A]: ["job.accept", "job.close"] };

    const live = await mount(businesses, "connecting");

    expect(live.watches).toHaveLength(0);
  });

  it("Given no Supabase in config, when the dashboard shows, then the watch stays down and the board is asked every 4 s", async () => {
    await mount(OWNER_A, "down");
    vi.mocked(readBoard).mockClear();

    await wait(4000);
    const afterFour = boardAsked();
    await wait(4000);

    expect(afterFour).toBe(1);
    expect(boardAsked()).toBe(2);
  });
});

describe("live dashboard changes (F3: within 5 seconds)", () => {
  it("Given the watch is live and the tab visible, when a job of the business changes, then the board is asked again at once", async () => {
    const live = await mountLive();

    act(() => live.change());
    await wait(0);

    expect(boardAsked()).toBe(1);
    expect(vi.mocked(readBoard).mock.calls[0]?.[0]).toBe(A);
  });

  it("Given the watch is live and balances are shown, when a job changes, then balances are asked again with the board", async () => {
    const live = await mountLive({ [A]: ["job.view_all", "balance.view_all"] });

    act(() => live.change());
    await wait(0);

    expect(boardAsked()).toBe(1);
    expect(balancesAsked()).toBe(1);
  });

  it("Given an event with a row payload, when it arrives, then nothing from the payload is used (only the ask again)", async () => {
    const answer = busyBoard();
    vi.mocked(readBoard).mockResolvedValue(answer);
    const live = await mountLive();
    const payload = {
      eventType: "UPDATE",
      new: { id: "row-1", business_id: B, address: "9 Secret St", amount_cents: 99_999 },
      old: { id: "row-1" },
    };

    act(() => live.change(payload));
    await wait(0);

    expect(vi.mocked(readBoard).mock.calls).toEqual([[A]]);
    expect(latest?.board).toEqual(answer);
    expect(JSON.stringify(latest)).not.toContain("9 Secret St");
  });

  it("Given the board was just asked for an event, when 4 more events come within 1 second, then the board is asked once more at the end of that second, not 4 times", async () => {
    const live = await mountLive();
    act(() => live.change());
    await wait(0);
    const afterFirst = boardAsked();

    for (let i = 0; i < 4; i += 1) {
      await wait(200);
      act(() => live.change());
    }
    await wait(100);
    const withinTheSecond = boardAsked();
    await wait(200);
    const atTheEnd = boardAsked();
    await wait(3000);

    expect(afterFirst).toBe(1);
    expect(withinTheSecond).toBe(1);
    expect(atTheEnd).toBe(2);
    expect(boardAsked()).toBe(2);
  });

  it("Given the tab is hidden, when a job changes, then the board is not asked until the tab is visible, then it is asked once", async () => {
    const live = await mountLive();
    await setVisible(false);

    act(() => live.change());
    await wait(10_000);
    const whileHidden = boardAsked();
    await setVisible(true);
    await wait(1500);

    expect(whileHidden).toBe(0);
    expect(boardAsked()).toBe(1);
  });

  it("Given an event, then hide, then 1 s passes, then the board is asked nothing until shown", async () => {
    const live = await mountLive();
    act(() => live.change());
    await wait(0);
    act(() => live.change());
    await setVisible(false);

    await wait(1000);
    const whileHidden = boardAsked();
    await wait(10_000);
    const stillHidden = boardAsked();
    await setVisible(true);
    await wait(500);

    expect(whileHidden).toBe(1);
    expect(stillHidden).toBe(1);
    expect(boardAsked()).toBe(2);
  });

  it("Given the board answered 403 or 404, when a job changes, then the board is not asked", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      vi.mocked(readBoard).mockRejectedValue(new ApiFailure(code));
      const live = await mountLive();

      act(() => live.change());
      await wait(5000);

      expect(boardAsked(), code).toBe(0);
      act(() => root.unmount());
      root = createRoot(host);
    }
    mounted = false;
  });
});

describe("live dashboard poll fallback", () => {
  it("Given the watch is connecting or down and the tab visible, when time passes, then the board is asked every 4 s", async () => {
    for (const status of ["connecting", "down"] as const) {
      await mount(OWNER_A, status);
      vi.mocked(readBoard).mockClear();

      await wait(4000);
      const afterFour = boardAsked();
      await wait(4000);

      expect(afterFour, status).toBe(1);
      expect(boardAsked(), status).toBe(2);
      act(() => root.unmount());
      root = createRoot(host);
    }
    mounted = false;
  });

  it("Given the watch is live and the tab visible, when time passes with no event, then the board is asked every 60 s, not every 4 s", async () => {
    await mountLive();

    await wait(30_000);
    const afterHalfMinute = boardAsked();
    await wait(31_000);

    expect(afterHalfMinute).toBe(0);
    expect(boardAsked()).toBe(1);
  });

  it("Given the watch was connecting or down, when it becomes live, then the board is asked once at once", async () => {
    for (const status of ["connecting", "down"] as const) {
      const live = await mount(OWNER_A, status);
      vi.mocked(readBoard).mockClear();

      act(() => live.setStatus("live"));
      await wait(0);
      const atOnce = boardAsked();
      await wait(2000);

      expect(atOnce, status).toBe(1);
      expect(boardAsked(), status).toBe(1);
      act(() => root.unmount());
      root = createRoot(host);
    }
    mounted = false;
  });

  it("Given the watch is live, when it goes down, then the 4 s poll starts again", async () => {
    const live = await mountLive();

    act(() => live.setStatus("down"));
    await wait(4100);
    const afterFour = boardAsked();
    await wait(4000);

    expect(afterFour).toBe(1);
    expect(boardAsked()).toBe(2);
  });

  it("Given the tab is hidden, when time passes, then the board is not asked (live or not)", async () => {
    for (const status of ["live", "connecting", "down"] as const) {
      const live = await mount(OWNER_A, "connecting");
      if (status !== "connecting") act(() => live.setStatus(status));
      await setVisible(false);
      vi.mocked(readBoard).mockClear();

      await wait(120_000);

      expect(boardAsked(), status).toBe(0);
      act(() => root.unmount());
      root = createRoot(host);
      visibility = "visible";
    }
    mounted = false;
  });
});
