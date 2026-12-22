// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, Log out after). The real Supabase
// client on the phone's own session storage: the log out that follows a delete must not need the
// network, or a restart would show the tabs of an account that is gone.
import { createSessionStore } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { screenFor } from "./shell-screen";
import { createSignOut } from "./sign-out";
import { createSupabaseAuthClient } from "./supabase-auth-client";

const keychain = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void keychain.set(key, value),
  deleteItemAsync: async (key: string) => void keychain.delete(key),
}));
vi.mock("react-native", () => ({ AppState: { addEventListener: () => undefined } }));

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** An app start: the session is read from the keychain. */
async function start() {
  const client = createSupabaseAuthClient("https://project.supabase.co", "sb_publishable_test");
  const store = createSessionStore(client);
  await store.start();
  return { client, store, screen: () => screenFor(store.state()) };
}

afterEach(() => {
  keychain.clear();
  vi.unstubAllGlobals();
});

describe("Log out after a delete (B324)", () => {
  it("Given the delete answers 200 and the network drops, then Welcome shows, also after a restart", async () => {
    let isOnline = true;
    const user = { id: DANI, aud: "authenticated", email: "dani@example.com" };
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      asked.push(new URL(input instanceof Request ? input.url : input).pathname);
      if (!isOnline) throw new TypeError("Network request failed");
      return new Response(JSON.stringify(user), {
        headers: { "content-type": "application/json" },
      });
    });
    const app = await start();
    const now = Math.floor(Date.now() / 1000);
    const claims = { sub: DANI, iat: now, exp: now + 3600 };
    const accessToken = `${base64Url({ alg: "HS256", typ: "JWT" })}.${base64Url(claims)}.c2ln`;
    await app.client.adoptSession({ accessToken, refreshToken: "refresh-dani" });
    const before = { now: app.screen(), restarted: (await start()).screen() };
    isOnline = false;
    asked.length = 0;

    await createSignOut(app.store).signOut();
    const after = app.screen();
    const restarted = await start();

    expect(before).toEqual({ now: "tabs", restarted: "tabs" });
    // It did try the server, with no network.
    expect(asked).toContain("/auth/v1/logout");
    expect(after).toBe("welcome");
    expect(restarted.screen()).toBe("welcome");
  });
});
