/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { appConfigKeys } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { CONFIG_PATH, getConfig, loadConfig } from "./config";

/** A fetch that answers config.json with this body and status. */
const answer = (body: string, status = 200) =>
  vi.fn(async (_url: string, _init?: RequestInit) => new Response(body, { status }));

describe("loadConfig", () => {
  it("Given a /config.json with valid values, when the web starts, then config is read with the same schema and names as the phone app", async () => {
    const fetch = answer(
      JSON.stringify({
        EXPO_PUBLIC_APP_ENV: "dev",
        EXPO_PUBLIC_API_URL: "https://api.example.com/",
        EXPO_PUBLIC_EMAIL_LOGIN: "off",
      }),
    );
    const config = await loadConfig(fetch);
    expect(config.EXPO_PUBLIC_APP_ENV).toBe("dev");
    expect(config.EXPO_PUBLIC_API_URL).toBe("https://api.example.com");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("Given config.json is fetched, then it is fetched from /config.json without cache", async () => {
    const fetch = answer("{}");
    await loadConfig(fetch);
    expect(fetch.mock.calls[0]?.[0]).toBe(CONFIG_PATH);
    expect(CONFIG_PATH).toBe("/config.json");
    expect(fetch.mock.calls[0]?.[1]?.cache).toBe("no-store");
  });

  it.each([
    ["missing (404)", answer("not found", 404)],
    ["not JSON", answer("<html>")],
    ["not an object", answer("[1,2]")],
    ["null", answer("null")],
    [
      "unreachable",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    ],
  ])(
    "Given /config.json is %s, when the web starts, then it fails fast saying config.json is not valid",
    async (_case, fetch) => {
      await expect(loadConfig(fetch)).rejects.toThrow(/config\.json/);
    },
  );

  it("Given a /config.json with a bad value, when the web starts, then the message names the variable but never its value", async () => {
    const fetch = answer(JSON.stringify({ EXPO_PUBLIC_API_URL: "not-a-url-secretish" }));
    const error = await loadConfig(fetch).then(
      () => new Error("no error"),
      (e: unknown) => e as Error,
    );
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain("config.json");
    expect(error.message).toContain("EXPO_PUBLIC_API_URL");
    expect(error.message).not.toContain("not-a-url-secretish");
  });

  it("Given a deployed EXPO_PUBLIC_APP_ENV with a plain http url, when the web starts, then it fails", async () => {
    const fetch = answer(
      JSON.stringify({
        EXPO_PUBLIC_APP_ENV: "prod",
        EXPO_PUBLIC_SUPABASE_URL: "http://x.example.com",
      }),
    );
    await expect(loadConfig(fetch)).rejects.toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
  });

  it("Given a value that is not a string, when the web starts, then it fails and names the variable", async () => {
    const fetch = answer(JSON.stringify({ EXPO_PUBLIC_API_URL: 42 }));
    await expect(loadConfig(fetch)).rejects.toThrow(/EXPO_PUBLIC_API_URL/);
  });

  it("Given a /config.json with a key the web does not know, when the web starts, then it fails and names the key, never its value", async () => {
    const fetch = answer(JSON.stringify({ SUPABASE_SECRET_KEY: "sb_secret_abc" }));
    const error = await loadConfig(fetch).then(
      () => new Error("no error"),
      (e: unknown) => e as Error,
    );
    expect(error.message).toContain("SUPABASE_SECRET_KEY");
    expect(error.message).not.toContain("sb_secret_abc");
  });

  it("Given config loaded, when a page reads it, then getConfig answers the same values without a second fetch", async () => {
    const fetch = answer(JSON.stringify({ EXPO_PUBLIC_APP_ENV: "staging" }));
    await loadConfig(fetch);
    expect(getConfig().EXPO_PUBLIC_APP_ENV).toBe("staging");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("no build-time env", () => {
  const files = (dir: URL): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? files(new URL(`${entry.name}/`, dir))
        : /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
          ? [readFileSync(new URL(entry.name, dir), "utf8")]
          : [],
    );

  it("Given the web source, then nothing reads import.meta.env (settings come from config.json)", () => {
    const sources = files(new URL("./", import.meta.url));
    expect(sources.length).toBeGreaterThan(3);
    expect(sources.filter((code) => code.includes("import.meta.env"))).toEqual([]);
  });
});

describe("committed public/config.json", () => {
  const file = JSON.parse(
    readFileSync(new URL("../public/config.json", import.meta.url), "utf8"),
  ) as Record<string, string>;

  it("Given the committed public/config.json, then its keys are exactly the app config keys", () => {
    expect(Object.keys(file).sort()).toEqual([...appConfigKeys].sort());
  });

  it("Given the committed public/config.json, when the web loads it, then it is valid", async () => {
    await expect(loadConfig(answer(JSON.stringify(file)))).resolves.toMatchObject({
      EXPO_PUBLIC_APP_ENV: "local",
    });
  });

  it("Given the committed public/config.json, then it is local, sets no server and every feature flag empty or off", () => {
    expect(file.EXPO_PUBLIC_APP_ENV).toBe("local");
    for (const [key, value] of Object.entries(file)) {
      if (key !== "EXPO_PUBLIC_APP_ENV" && key !== "EXPO_PUBLIC_WEB_STAY_LOGGED_IN") {
        expect(value, key).toBe("");
      }
    }
  });

  // B118: spec agent-os/specs/2026-12-15-0135-web-stay-logged-in
  // Off until B107 hosting forwards /auth/web-session: a build of this file must never offer a
  // box that does nothing. Set it to "on" by hand to try it with the Vite proxy.
  it("Given the repo's local apps/web/public/config.json, then it sets EXPO_PUBLIC_WEB_STAY_LOGGED_IN to off", () => {
    expect(file.EXPO_PUBLIC_WEB_STAY_LOGGED_IN).toBe("off");
  });
});

// B118: the remembered session cookie is first-party only when /auth/web-session is on the web's
// own origin. Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
describe("Vite dev server", () => {
  it("Given the Vite dev server, when the web calls /auth/web-session/*, then it is forwarded to the API on the same origin", async () => {
    const viteConfig = (await import("../vite.config")).default as {
      server?: { proxy?: Record<string, string | { target?: string }> };
    };

    const rule = viteConfig.server?.proxy?.["/auth/web-session"];
    const target = typeof rule === "string" ? rule : rule?.target;

    const port = /^PORT=(\d+)$/m.exec(
      readFileSync(new URL("../../../.env.example", import.meta.url), "utf8"),
    )?.[1];

    expect(target).toBe(`http://localhost:${port}`);
    // /v1: the dev web calls the API on its own origin (no CORS on the API; local run, B229)
    expect(Object.keys(viteConfig.server?.proxy ?? {})).toEqual(["/auth/web-session", "/v1"]);
    const v1 = viteConfig.server?.proxy?.["/v1"];
    expect(typeof v1 === "string" ? v1 : v1?.target).toBe(`http://localhost:${port}`);
  });
});
