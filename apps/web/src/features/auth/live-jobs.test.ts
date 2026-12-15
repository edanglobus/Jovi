// Spec: agent-os/specs/2026-12-14-2359-web-live-board (Subscribe, Live changes). The LiveJobs
// port from the auth door: no Supabase in config stays down; the Supabase adapter (on a faked
// supabase-js client, no network) watches one business's jobs and passes no row on.
import { afterEach, describe, expect, it, type Mock, vi } from "vitest";
import { A, API_URL, CONFIGURED, loadPage, stubBrowser } from "../../../test/auth.fake";

type Handler = (payload: unknown) => void;
type StatusHandler = (status: string, error?: Error) => void;

const supabase = vi.hoisted(() => {
  const state = {
    createClient: undefined as unknown as Mock,
    channels: [] as Array<{
      name: string;
      on: Mock;
      subscribe: Mock;
      unsubscribe: Mock;
      handler?: (payload: unknown) => void;
      status?: (status: string, error?: Error) => void;
    }>,
    removeChannel: undefined as unknown as Mock,
  };
  return state;
});

vi.mock("@supabase/supabase-js", async () => {
  const { vi: v } = await import("vitest");
  supabase.removeChannel = v.fn(async () => "ok");
  supabase.createClient = v.fn(() => ({
    auth: {
      signInWithOtp: v.fn(async () => ({ error: null })),
      verifyOtp: v.fn(async () => ({ data: { session: null }, error: null })),
      getSession: v.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: v.fn(() => ({ data: { subscription: { unsubscribe: v.fn() } } })),
      signOut: v.fn(async () => ({ error: null })),
    },
    channel: v.fn((name: string) => {
      const channel = {
        name,
        handler: undefined as Handler | undefined,
        status: undefined as StatusHandler | undefined,
        on: v.fn((_type: string, _filter: unknown, handler: Handler) => {
          channel.handler = handler;
          return channel;
        }),
        subscribe: v.fn((status?: StatusHandler) => {
          channel.status = status;
          return channel;
        }),
        unsubscribe: v.fn(async () => "ok"),
      };
      supabase.channels.push(channel);
      return channel;
    }),
    removeChannel: supabase.removeChannel,
    removeAllChannels: v.fn(async () => []),
  }));
  return { createClient: supabase.createClient };
});

const listeners = () => ({ onChange: vi.fn(), onStatus: vi.fn() });
const lastStatus = (onStatus: Mock) => onStatus.mock.calls.at(-1)?.[0];

afterEach(() => {
  supabase.channels.length = 0;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function watchA() {
  stubBrowser();
  const { auth } = await loadPage(CONFIGURED);
  const on = listeners();
  const stop = auth.getWebAuth().liveJobs.watch(A, on);
  return { on, stop, channel: supabase.channels[0] };
}

describe("live jobs port", () => {
  it("Given no Supabase in config, when the dashboard shows, then the watch stays down", async () => {
    stubBrowser();
    const { auth } = await loadPage({ EXPO_PUBLIC_API_URL: API_URL });
    const on = listeners();

    const stop = auth.getWebAuth().liveJobs.watch(A, on);

    expect(lastStatus(on.onStatus)).toBe("down");
    expect(on.onChange).not.toHaveBeenCalled();
    expect(typeof stop).toBe("function");
    expect(supabase.channels).toHaveLength(0);
  });

  it("Given the dashboard shows business A, when it mounts, then it watches job changes of business A only (postgres_changes on jobs.board_changes, filter business_id=eq.A)", async () => {
    const { channel } = await watchA();

    expect(supabase.channels).toHaveLength(1);
    expect(channel?.on).toHaveBeenCalledTimes(1);
    expect(channel?.on.mock.calls[0]?.[0]).toBe("postgres_changes");
    expect(channel?.on.mock.calls[0]?.[1]).toEqual({
      event: "*",
      schema: "jobs",
      table: "board_changes",
      filter: `business_id=eq.${A}`,
    });
    expect(channel?.subscribe).toHaveBeenCalledTimes(1);
  });

  it("Given a watch, when it starts, then it uses the tab's one Supabase client (so it carries the session token)", async () => {
    await watchA();

    expect(supabase.createClient).toHaveBeenCalledTimes(1);
  });

  it("Given a watch, when the channel is subscribed, fails, times out or closes, then the status is live or down (connecting before that)", async () => {
    const { on, channel } = await watchA();
    const before = lastStatus(on.onStatus) ?? "connecting";

    const seen = [
      "SUBSCRIBED",
      "CHANNEL_ERROR",
      "SUBSCRIBED",
      "TIMED_OUT",
      "SUBSCRIBED",
      "CLOSED",
    ].map((status) => {
      channel?.status?.(status);
      return lastStatus(on.onStatus);
    });

    expect(before).toBe("connecting");
    expect(seen).toEqual(["live", "down", "live", "down", "live", "down"]);
  });

  it("Given an event with a row payload, when it arrives, then nothing from the payload is used (only the ask again)", async () => {
    const { on, channel } = await watchA();
    channel?.status?.("SUBSCRIBED");

    channel?.handler?.({
      eventType: "UPDATE",
      schema: "jobs",
      table: "board_changes",
      new: { business_id: A, changed_at: "2026-12-14T23:59:00Z", address: "9 Secret St" },
      old: { business_id: A },
    });

    expect(on.onChange).toHaveBeenCalledTimes(1);
    expect(on.onChange).toHaveBeenCalledWith();
  });

  it("Given the dashboard is watching, when the watch stops, then the channel is removed", async () => {
    const { stop, channel } = await watchA();

    stop();

    expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
  });
});
