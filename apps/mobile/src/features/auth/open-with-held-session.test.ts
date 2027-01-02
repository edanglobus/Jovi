// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1030): the app opens with the log in the phone
// holds. The app's own `api` and session store on the real Supabase client, its keychain and a fake network.
import { getHealth } from "@jovi/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screenFor } from "./shell-screen";

const keychain = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void keychain.set(key, value),
  deleteItemAsync: async (key: string) => void keychain.delete(key),
}));
vi.mock("react-native", () => ({ AppState: { addEventListener: () => undefined } }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "0193b6a0-7c00-7000-8000-0000000000b1" }));
vi.mock("../../config", () => ({
  config: {
    EXPO_PUBLIC_API_URL: "https://api.test",
    EXPO_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  },
}));

const ANN = { id: "0193b6a0-7c00-7000-8000-0000000000a1", aud: "authenticated" };
const session = (token: string, expiresAt: number) => ({
  access_token: token,
  refresh_token: "refresh-ann",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiresAt,
  user: ANN,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A start of the app two hours after the last use, and the calls that reached our API. */
async function start(supabase: () => Promise<Response>) {
  vi.resetModules();
  const anHourAgo = Math.floor(Date.now() / 1000) - 3600;
  const { deviceStorage } = await import("./device-storage");
  await deviceStorage.setItem(
    "sb-project-auth-token",
    JSON.stringify(session("old-token", anHourAgo)),
  );
  const sent: (string | null)[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: { headers: Headers }) => {
    if (String(url).startsWith("https://project.supabase.co")) return supabase();
    sent.push(new Headers(init?.headers).get("authorization"));
    return json(200, { status: "ok" });
  });
  const { api, sessionStore } = await import("./app-auth");
  const screens: string[] = [];
  sessionStore.subscribe(() => screens.push(screenFor(sessionStore.state())));
  return { api, sessionStore, sent, screens };
}

beforeEach(() => {
  keychain.clear();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("The app opens with the log in the phone holds", () => {
  it("Given an old token and no connection, then the tabs show, never log in, and nothing goes out without a token", async () => {
    const app = await start(async () => {
      throw new TypeError("Network request failed");
    });
    await app.sessionStore.start();
    const answer = await app.api.call(getHealth, {});

    expect(new Set(app.screens)).toEqual(new Set(["tabs"]));
    expect(answer).toMatchObject({ ok: false, error: { code: "service_unavailable" } });
    expect(app.sent).toEqual([]);
  }, 40_000);

  it("Given an old token and a slow line, then the tabs show first and calls go out with the new token", async () => {
    let answerNow: (answer: Response) => void = () => undefined;
    const app = await start(
      () =>
        new Promise((resolve) => {
          answerNow = resolve;
        }),
    );
    const started = app.sessionStore.start();
    await vi.waitFor(() => expect(app.screens).toEqual(["tabs"]));
    const call = app.api.call(getHealth, {});
    answerNow(json(200, session("new-token", Math.floor(Date.now() / 1000) + 3600)));
    await started;
    await call;

    expect(app.sent).toEqual(["Bearer new-token"]);
    expect(app.screens).not.toContain("welcome");
  });

  it("Given a log in that is over on the server, then log in shows", async () => {
    const app = await start(async () =>
      json(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" }),
    );
    await app.sessionStore.start();

    expect(app.screens.at(-1)).toBe("welcome");
  });
});
