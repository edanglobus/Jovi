// Spec: agent-os/specs/2026-12-14-2205-web-login (Session). The real supabase-js adapter runs
// against a fetch that answers like Supabase Auth; no network.
import type { PhoneE164 } from "@jovi/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CODE,
  memoryStorage,
  OWNER,
  PUBLISHABLE_KEY,
  SUPABASE_URL,
  stubBrowser,
  tokenWith,
  webTokenWith,
} from "../../../test/auth.fake";
import { createSupabaseWeb } from "./supabase-auth-client";

// The real supabase-js client, kept so a test can watch what Realtime is told (B118).
const clients = vi.hoisted(() => [] as unknown[]);
vi.mock("@supabase/supabase-js", async (importOriginal) => {
  const real = await importOriginal<typeof import("@supabase/supabase-js")>();
  return {
    ...real,
    createClient: (...args: Parameters<typeof real.createClient>) => {
      const client = real.createClient(...args);
      clients.push(client);
      return client;
    },
  };
});

const PHONE = "+15552140198" as PhoneE164;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("web Supabase auth client", () => {
  it("Given a signed-in owner, when the session is saved, then it is written only to the tab's sessionStorage, never to localStorage", async () => {
    const { tab, local } = stubBrowser();
    const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;

    const result = await auth.verifyCode(PHONE, CODE);

    expect(result).toMatchObject({ ok: true, value: { accessToken: tokenWith(OWNER, 1) } });
    expect(tab.setItem).toHaveBeenCalled();
    expect(tab.length).toBeGreaterThan(0);
    expect(local.setItem).not.toHaveBeenCalled();
    expect(local.length).toBe(0);
  });

  it("Given a signed-in owner, when the page reloads in the same tab, then they are still signed in", async () => {
    const tab = memoryStorage();
    stubBrowser({ tab });
    await createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient.verifyCode(PHONE, CODE);
    vi.unstubAllGlobals();
    stubBrowser({ tab });

    const afterReload = await createSupabaseWeb(
      SUPABASE_URL,
      PUBLISHABLE_KEY,
    ).authClient.getSession();

    expect(afterReload).toEqual({ accessToken: tokenWith(OWNER, 1), userId: "user-1" });
  });

  it("Given a signed-in owner, when a new tab opens (empty sessionStorage), then no one is signed in", async () => {
    stubBrowser();
    await createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient.verifyCode(PHONE, CODE);
    vi.unstubAllGlobals();
    stubBrowser();

    const inNewTab = await createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient.getSession();

    expect(inNewTab).toBeNull();
  });

  it("Given a wrong code, when it is sent, then the adapter answers wrong_code and nothing is saved", async () => {
    const { tab } = stubBrowser();
    const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;

    const result = await auth.verifyCode(PHONE, "000000");

    expect(result).toEqual({ ok: false, error: "wrong_code" });
    expect(tab.length).toBe(0);
  });

  it("Given a signed-in owner, when they sign out, then the tab's session is removed", async () => {
    const { tab } = stubBrowser();
    const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;
    await auth.verifyCode(PHONE, CODE);

    await auth.signOut();

    expect(await auth.getSession()).toBeNull();
    expect(tab.length).toBe(0);
  });
});

// B118: spec agent-os/specs/2026-12-15-0135-web-stay-logged-in
describe("web Supabase auth client: remembered session (B118)", () => {
  it("Given a remembered session, when the access token changes, then Realtime gets the new token", async () => {
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
    });
    try {
      vi.setSystemTime(Date.parse("2026-12-15T15:00:00Z"));
      stubBrowser({ webSession: { refresh: 200 } });
      clients.length = 0;
      const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;
      const client = clients.at(-1) as SupabaseClient;
      const setAuth = vi.spyOn(client.realtime, "setAuth");
      await auth.verifyCode(PHONE, CODE, { remember: true });

      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

      const tokens = setAuth.mock.calls.map(([token]) => token);
      expect(tokens).toContain(webTokenWith(OWNER, 100));
      expect(tokens.at(-1)).toBe(webTokenWith(OWNER, 201));
    } finally {
      vi.useRealTimers();
    }
  });
});
