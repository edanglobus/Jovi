// B107: the API's service also serves the owner web (ADR 0021).
// Spec: agent-os/specs/2026-12-21-0645-host-owner-web/acceptance.md (HW<n>).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseAppConfig } from "@jovi/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { loadConfig, webPublicConfig } from "../config";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { rejectAllTokens } from "./token";
import { createWebHost } from "./web-host";

const SUPABASE = "https://abc123.supabase.co";
const INDEX = '<!doctype html><html><body><div id="root"></div></body></html>';
const SCRIPT = `console.log(${JSON.stringify("x".repeat(2000))});`;

let webDir: string;
let outside: string;

beforeAll(() => {
  const root = mkdtempSync(join(tmpdir(), "jovi-web-"));
  webDir = join(root, "web");
  mkdirSync(join(webDir, "assets"), { recursive: true });
  writeFileSync(join(webDir, "index.html"), INDEX);
  writeFileSync(join(webDir, "assets", "index-abc123.js"), SCRIPT);
  writeFileSync(join(webDir, "look.js"), "(() => {})();");
  writeFileSync(join(webDir, "favicon.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  // The build ships public/config.json for local use; the API's answer must win (HW11).
  writeFileSync(join(webDir, "config.json"), '{"EXPO_PUBLIC_APP_ENV":"local"}');
  outside = join(root, "secret.txt");
  writeFileSync(outside, "outside the web folder");
});

const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};

const devEnv = {
  ...required,
  APP_ENV: "dev",
  PUBLIC_API_URL: "https://jovi-api.example.run.app",
  SUPABASE_URL: SUPABASE,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
  SUPABASE_SECRET_KEY: "sb_secret_never_in_config_json",
  WEB_STAY_LOGGED_IN: "on",
};

const appWith = (env: Record<string, string> | undefined) =>
  createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: rejectAllTokens,
    ...(env
      ? { web: createWebHost({ dir: webDir, publicConfig: webPublicConfig(loadConfig(env)) }) }
      : {}),
  });

describe("off by default", () => {
  it("HW1. Given no WEB_DIR, when GET / and GET /config.json, then both answer the JSON 404 as today", async () => {
    const app = appWith(undefined);

    for (const path of ["/", "/config.json"]) {
      const response = await app.request(path);
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toMatch(/json/);
    }
  });
});

describe("pages and files", () => {
  it("HW2. Given a web folder, when GET /, then it answers 200 with index.html, cache-control: no-cache and a content security policy with frame-ancestors 'none'", async () => {
    const response = await appWith(devEnv).request("/");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/text\/html/);
    expect(response.headers.get("cache-control")).toBe("no-cache");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toBe(INDEX);
  });

  // B325, spec agent-os/specs/2026-12-23-0041-terms-privacy-pages (The pages)
  it.each(["/terms", "/privacy"])(
    "Given the API serves the web, when `%s` is asked for with no session, then it answers 200 with the web page",
    async (path) => {
      const response = await appWith(devEnv).request(path);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toMatch(/text\/html/);
      expect(await response.text()).toBe(INDEX);
    },
  );

  // B478, spec agent-os/specs/2026-12-22-2345-invite-channels (Join page)
  it("Given the join page, when a browser opens it, then no referrer leaves it and search engines skip it; other pages stay as they are", async () => {
    const app = appWith(devEnv);

    const joinPage = await app.request("/join");
    const jobs = await app.request("/jobs");

    expect(joinPage.status).toBe(200);
    expect(joinPage.headers.get("referrer-policy")).toBe("no-referrer");
    expect(joinPage.headers.get("x-robots-tag")).toBe("noindex");
    expect(jobs.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(jobs.headers.get("x-robots-tag")).toBeNull();
  });

  it("Given store addresses in the API's config, when /config.json is read, then it holds them; an http one is refused", async () => {
    const stores = {
      APP_STORE_URL: "https://apps.apple.com/app/id1",
      PLAY_STORE_URL: "https://play.google.com/store/apps/details?id=x",
    };

    const answer = await (await appWith({ ...devEnv, ...stores }).request("/config.json")).json();

    expect(answer).toMatchObject({
      EXPO_PUBLIC_APP_STORE_URL: stores.APP_STORE_URL,
      EXPO_PUBLIC_PLAY_STORE_URL: stores.PLAY_STORE_URL,
    });
    expect(() => loadConfig({ ...devEnv, APP_STORE_URL: "http://apps.example" })).toThrow(
      /APP_STORE_URL/,
    );
  });

  it("HW3. Given a web folder, when GET /jobs (a page of the router), then it answers index.html", async () => {
    const app = appWith(devEnv);

    for (const path of ["/jobs", "/insights/history", "/index.html"]) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-cache");
      expect(await response.text()).toBe(INDEX);
    }
  });

  // B673: /look.js sets the look before the first paint; an old copy for an hour would flash.
  it("Given the web has a new version, when GET /look.js, then the browser asks again each time (no-cache); another file with no hash stays for an hour", async () => {
    const app = appWith(devEnv);

    const look = await app.request("/look.js");
    const icon = await app.request("/favicon.svg");

    expect(look.headers.get("content-type")).toMatch(/javascript/);
    expect(look.headers.get("cache-control")).toBe("no-cache");
    expect(icon.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("HW4. Given a web folder, when GET /assets/index-abc123.js, then it answers the file as JavaScript with cache-control: public, max-age=31536000, immutable", async () => {
    const response = await appWith(devEnv).request("/assets/index-abc123.js");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/javascript/);
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await response.text()).toBe(SCRIPT);
  });

  it("HW4. Given a browser that takes gzip, when GET a large asset, then it comes gzipped and still reads the same", async () => {
    const response = await appWith(devEnv).request("/assets/index-abc123.js", {
      headers: { "accept-encoding": "gzip, br" },
    });

    expect(response.headers.get("content-encoding")).toBe("gzip");
    expect(response.headers.get("vary")).toMatch(/accept-encoding/i);
    const plain = await new Response(
      response.body?.pipeThrough(new DecompressionStream("gzip")),
    ).text();
    expect(plain).toBe(SCRIPT);
  });

  it("HW5. Given a web folder, when GET /assets/missing.js, then it answers 404, not index.html", async () => {
    const response = await appWith(devEnv).request("/assets/missing.js");

    expect(response.status).toBe(404);
    expect(await response.text()).not.toBe(INDEX);
  });

  it("HW6. Given a web folder with favicon.svg, when GET /favicon.svg, then it answers the file as SVG", async () => {
    const response = await appWith(devEnv).request("/favicon.svg");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/image\/svg\+xml/);
  });

  it("HW7. Given a web folder, when GET a path that climbs out of it (/../, %2e%2e), then it never answers a file outside the folder", async () => {
    const app = appWith(devEnv);

    for (const path of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/assets/%2e%2e/%2e%2e/secret.txt",
      "/%2e%2e%2fsecret.txt",
      "/assets/..%5c..%5csecret.txt",
      "/%00",
      "/%E0%A4%A",
    ]) {
      const response = await app.request(`http://localhost${path}`);
      expect(await response.text(), path).not.toContain("outside the web folder");
    }
  });

  it("HW7. Given a build read once at start, when a file is added to the folder later, then it is not served (nothing is read per request)", async () => {
    const app = appWith(devEnv);
    writeFileSync(join(webDir, "assets", "late.js"), "late");

    expect((await app.request("/assets/late.js")).status).toBe(404);
  });

  it("HW8. Given a web folder, when POST /jobs, then it answers 404", async () => {
    const response = await appWith(devEnv).request("/jobs", { method: "POST" });

    expect(response.status).toBe(404);
  });

  // B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
  it("Given the owner web is hosted, when `/e/` or an unknown path under it is asked for, then the API answers, never the web page", async () => {
    const app = appWith(devEnv);

    for (const path of ["/e", "/e/", "/e/nope", "/e/nope/more"]) {
      const response = await app.request(path);

      expect(response.status, path).toBe(404);
      expect(await response.text(), path).not.toBe(INDEX);
    }
  });

  // B654. Spec: agent-os/specs/2026-12-25-2200-job-by-link/b654.md
  it("Given the owner web is hosted, when `/j`, `/j/` or an unknown path under it is asked for, then the API answers, never the web page", async () => {
    const app = appWith(devEnv);

    for (const path of ["/j", "/j/", "/j/nope", "/j/nope/more", "/j/nope/accept"]) {
      const response = await app.request(path);

      expect(response.status, path).toBe(404);
      expect(await response.text(), path).not.toBe(INDEX);
    }
  });

  it('HW9. Given a web folder, when GET /v1/nope, /auth/nope, /email/nope and /r/nope, then each answers the API error (401 on /v1 with no token, else 404), never the web page, and GET /health still answers {"status":"ok"}', async () => {
    const app = appWith(devEnv);

    for (const path of ["/v1/nope", "/auth/nope", "/email/nope", "/r/nope"]) {
      const response = await app.request(path);
      // /v1 checks the token first, so with none it answers 401; the others 404.
      expect(response.status, path).toBe(path.startsWith("/v1/") ? 401 : 404);
      // The public pages (/email, /r) answer their own HTML 404; never the web page.
      expect(await response.text(), path).not.toBe(INDEX);
    }
    // Docs are off here: /docs is the API's path all the same, never the web page.
    expect(await (await app.request("/docs")).text()).not.toBe(INDEX);
    const health = await app.request("/health");
    expect(await health.json()).toEqual({ status: "ok" });
  });
});

describe("one address", () => {
  const navigate = { "sec-fetch-mode": "navigate" };

  it("HW19. Given PUBLIC_API_URL on another host, when a browser opens a page on the old host, then it answers 302 to the same path and query on PUBLIC_API_URL, no-store", async () => {
    const response = await appWith(devEnv).request("http://old.example.run.app/jobs?day=1", {
      headers: navigate,
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://jovi-api.example.run.app/jobs?day=1");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("HW20. Given the PUBLIC_API_URL host, or no PUBLIC_API_URL, when a browser opens a page, then it answers the page", async () => {
    const { PUBLIC_API_URL: _, ...noUrl } = devEnv;

    const right = await appWith(devEnv).request("http://jovi-api.example.run.app/jobs", {
      headers: navigate,
    });
    const withPort = await appWith(devEnv).request("http://jovi-api.example.run.app:443/jobs", {
      headers: navigate,
    });
    const unset = await appWith(noUrl).request("http://old.example.run.app/jobs", {
      headers: navigate,
    });

    expect(await right.text()).toBe(INDEX);
    expect(await withPort.text()).toBe(INDEX);
    expect(await unset.text()).toBe(INDEX);
  });

  it("HW21. Given the old host, when the API, /config.json or an asset is asked, or a page by something that is not a browser, then nothing redirects", async () => {
    const app = appWith(devEnv);
    const old = "http://old.example.run.app";

    expect((await app.request(`${old}/health`, { headers: navigate })).status).toBe(200);
    expect((await app.request(`${old}/v1/jobs`, { headers: navigate })).status).toBe(401);
    expect((await app.request(`${old}/config.json`, { headers: navigate })).status).toBe(200);
    expect((await app.request(`${old}/assets/index-abc123.js`, { headers: navigate })).status).toBe(
      200,
    );
    // The deploy test reads the page on the new version's own url, without browser headers.
    expect((await app.request(`${old}/`)).status).toBe(200);
  });

  it("HW22. Given a path that looks like another site (//evil.example), when a browser opens it on the old host, then the redirect stays on PUBLIC_API_URL", async () => {
    const response = await appWith(devEnv).request("http://old.example.run.app//evil.example/x", {
      headers: navigate,
    });

    expect(new URL(response.headers.get("location") ?? "").host).toBe("jovi-api.example.run.app");
  });
});

describe("config for the web", () => {
  it('HW10. Given APP_ENV dev, PUBLIC_API_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and WEB_STAY_LOGGED_IN on, when GET /config.json, then it answers no-store JSON with exactly the five keys and stay logged in "on", which the shared app schema accepts', async () => {
    const response = await appWith(devEnv).request("/config.json");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as Record<string, string>;
    expect(body).toEqual({
      EXPO_PUBLIC_APP_ENV: "dev",
      EXPO_PUBLIC_API_URL: "https://jovi-api.example.run.app",
      EXPO_PUBLIC_SUPABASE_URL: SUPABASE,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
      EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "on",
    });
    expect(() => parseAppConfig(body)).not.toThrow();
  });

  it('HW10b. Given no WEB_STAY_LOGGED_IN, when GET /config.json, then EXPO_PUBLIC_WEB_STAY_LOGGED_IN is "off" (on only after the GoTrue hand check)', async () => {
    const { WEB_STAY_LOGGED_IN: _, ...rest } = devEnv;
    const body = (await (await appWith(rest).request("/config.json")).json()) as Record<
      string,
      string
    >;

    expect(body.EXPO_PUBLIC_WEB_STAY_LOGGED_IN).toBe("off");
  });

  it("HW11. Given the web folder also has a config.json (the build's local one), when GET /config.json, then the API's answer is served, not the file", async () => {
    const body = (await (await appWith(devEnv).request("/config.json")).json()) as Record<
      string,
      string
    >;

    expect(body.EXPO_PUBLIC_APP_ENV).toBe("dev");
  });

  it("HW12. Given SUPABASE_SECRET_KEY is set, when GET /config.json, then the body never holds it, and a value that is not set is left out", async () => {
    const { SUPABASE_PUBLISHABLE_KEY: _, ...noKey } = devEnv;
    const text = await (await appWith(noKey).request("/config.json")).text();

    expect(text).not.toContain("sb_secret_");
    expect(JSON.parse(text)).not.toHaveProperty("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  });

  it("HW13. Given the content security policy, when read, then connect-src allows self, the Supabase url and its wss: host", async () => {
    const policy = (await appWith(devEnv).request("/")).headers.get("content-security-policy");
    const connect = policy?.split(";").find((part) => part.trim().startsWith("connect-src"));

    expect(connect).toContain("'self'");
    expect(connect).toContain(SUPABASE);
    expect(connect).toContain("wss://abc123.supabase.co");
  });
});

describe("fail fast", () => {
  it("HW14. Given no PUBLIC_API_URL, when GET /config.json through Cloud Run (x-forwarded-proto https), then the API url is the page's own origin and the API still starts", async () => {
    const { PUBLIC_API_URL: _, ...rest } = devEnv;
    const app = appWith({ ...rest, WEB_DIR: webDir });

    const body = (await (
      await app.request("http://jovi.example.run.app/config.json", {
        headers: { "x-forwarded-proto": "https" },
      })
    ).json()) as Record<string, string>;

    expect(body.EXPO_PUBLIC_API_URL).toBe("https://jovi.example.run.app");
    expect(() => parseAppConfig(body)).not.toThrow();
  });

  it("HW15. Given WEB_DIR pointing at a folder with no index.html, when the web host is made, then it throws naming WEB_DIR", () => {
    const empty = mkdtempSync(join(tmpdir(), "jovi-empty-"));

    expect(() => createWebHost({ dir: empty, publicConfig: {} })).toThrow(/WEB_DIR/);
  });
});

describe("permissions", () => {
  it("HW18. Given no token, when GET / or /config.json, then it answers (public, like the login page) and /v1/* still answers 401 without a token", async () => {
    const app = appWith(devEnv);

    expect((await app.request("/")).status).toBe(200);
    expect((await app.request("/config.json")).status).toBe(200);
    expect((await app.request("/v1/jobs")).status).toBe(401);
  });
});

// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328).
describe("Support address in /config.json", () => {
  const configJson = async (env: Record<string, string>) =>
    (await (await appWith(env).request("/config.json")).json()) as Record<string, string>;

  it("Given the API has `SUPPORT_EMAIL`, when `/config.json` is read, then `EXPO_PUBLIC_SUPPORT_EMAIL` holds it; not set, then the key is left out", async () => {
    const set = await configJson({ ...devEnv, SUPPORT_EMAIL: "support@example.com" });
    const unset = await configJson(devEnv);

    expect(set.EXPO_PUBLIC_SUPPORT_EMAIL).toBe("support@example.com");
    expect(unset).not.toHaveProperty("EXPO_PUBLIC_SUPPORT_EMAIL");
    // The web refuses keys it does not know: what the API serves must load there.
    expect(() => parseAppConfig(set)).not.toThrow();
    expect(parseAppConfig(set)).toHaveProperty("EXPO_PUBLIC_SUPPORT_EMAIL", "support@example.com");
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The switch, B893).
describe("The new look in /config.json", () => {
  const configJson = async (env: Record<string, string>) =>
    (await (await appWith(env).request("/config.json")).json()) as Record<string, string>;

  it("Given the API has `NEW_LOOK`, when `/config.json` is read, then `EXPO_PUBLIC_NEW_LOOK` holds it; not set, then the key is left out", async () => {
    const set = await configJson({ ...devEnv, NEW_LOOK: "choice" });
    const unset = await configJson({ ...devEnv, NEW_LOOK: "" });

    expect(parseAppConfig(set)).toHaveProperty("EXPO_PUBLIC_NEW_LOOK", "choice");
    expect(unset).not.toHaveProperty("EXPO_PUBLIC_NEW_LOOK");
  });

  it("Given another value, when the API starts, then it stops and names `NEW_LOOK`, never the value", () => {
    const run = () => loadConfig({ ...devEnv, NEW_LOOK: "maybe-xyz" });

    expect(run).toThrow(/NEW_LOOK/);
    expect(run).not.toThrow(/maybe-xyz/);
  });
});
