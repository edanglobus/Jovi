import { describe, expect, it } from "vitest";
import { appConfigKeys, parseAppConfig, passwordLogin, webStayLoggedIn } from "./app-config";

describe("parseAppConfig", () => {
  it("Given no EXPO_PUBLIC_ values, when the app config loads, then APP_ENV is local and the API url is not set", () => {
    const config = parseAppConfig({});
    expect(config.EXPO_PUBLIC_APP_ENV).toBe("local");
    expect(config.EXPO_PUBLIC_API_URL).toBeUndefined();
  });

  it("Given EXPO_PUBLIC_API_URL that is not a url, when the app config loads, then it fails and the message names the variable but not its value", () => {
    expect(() => parseAppConfig({ EXPO_PUBLIC_API_URL: "not-a-url-xyz" })).toThrow(
      /EXPO_PUBLIC_API_URL/,
    );
    expect(() => parseAppConfig({ EXPO_PUBLIC_API_URL: "not-a-url-xyz" })).not.toThrow(
      /not-a-url-xyz/,
    );
  });

  it("Given an EXPO_PUBLIC_API_URL with a trailing slash, when the app config loads, then the slash is dropped", () => {
    expect(
      parseAppConfig({ EXPO_PUBLIC_API_URL: "https://api.example.com/" }).EXPO_PUBLIC_API_URL,
    ).toBe("https://api.example.com");
  });

  it("Given empty values from .env.example, when the app config loads, then they count as not set", () => {
    const config = parseAppConfig({
      EXPO_PUBLIC_API_URL: "",
      EXPO_PUBLIC_SUPABASE_URL: "",
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      EXPO_PUBLIC_APP_ENV: "",
      EXPO_PUBLIC_EMAIL_LOGIN: "",
    });
    expect(config).toEqual({ EXPO_PUBLIC_APP_ENV: "local" });
  });

  it("lists every name the app reads, all EXPO_PUBLIC_ and none that looks like a secret", () => {
    expect(appConfigKeys.every((key) => key.startsWith("EXPO_PUBLIC_"))).toBe(true);
    expect(
      appConfigKeys.filter((key) => /SERVICE_ROLE|SECRET|PRIVATE|PASSWORD|DATABASE/.test(key)),
    ).toEqual([]);
  });

  it("Given the app config flag `passwordLogin` is not set, when the app config loads, then it is off by default (web); the phone app turns it on", () => {
    expect(passwordLogin(parseAppConfig({}))).toBe(false);
    expect(passwordLogin(parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "off" }))).toBe(false);
    expect(passwordLogin(parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "on" }))).toBe(true);
  });

  it("Given EXPO_PUBLIC_EMAIL_LOGIN that is not on or off, when the app config loads, then it fails", () => {
    expect(() => parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "yes" })).toThrow(
      /EXPO_PUBLIC_EMAIL_LOGIN/,
    );
  });

  it("Given a deployed APP_ENV, when the API or Supabase url is plain http, then the app config fails and names it (tokens never go over http)", () => {
    for (const name of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_SUPABASE_URL"]) {
      expect(() =>
        parseAppConfig({ EXPO_PUBLIC_APP_ENV: "dev", [name]: "http://api.example.com" }),
      ).toThrow(new RegExp(name));
      expect(
        parseAppConfig({ EXPO_PUBLIC_APP_ENV: "local", [name]: "http://localhost:8080" }),
      ).toBeTruthy();
      expect(
        parseAppConfig({ EXPO_PUBLIC_APP_ENV: "prod", [name]: "https://api.example.com" }),
      ).toBeTruthy();
    }
  });

  it("Given EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY set to an sb_publishable_ key, when the app config loads, then it is kept", () => {
    // Built from parts so the secret scanner does not read a test value as a real key.
    const key = ["sb", "publishable", "placeholder"].join("_");
    expect(
      parseAppConfig({ EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key })
        .EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ).toBe(key);
  });

  it("Given EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY set to an sb_secret_ key, when the app config loads, then it fails and names the variable, never the value", () => {
    const env = { EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_hunter2" };
    expect(() => parseAppConfig(env)).toThrow(/EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
    expect(() => parseAppConfig(env)).not.toThrow(/hunter2/);
  });

  it("Given EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY set to a legacy service_role JWT, when the app config loads, then it fails", () => {
    const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, "");
    const jwt = (role: string) => `${part({ alg: "HS256" })}.${part({ role })}.sig`;
    expect(() =>
      parseAppConfig({ EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt("service_role") }),
    ).toThrow(/EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
    expect(
      parseAppConfig({ EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt("anon") })
        .EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ).toBeDefined();
  });

  // B118: spec agent-os/specs/2026-12-15-0135-web-stay-logged-in
  it("Given the shared app config, when EXPO_PUBLIC_WEB_STAY_LOGGED_IN is missing it reads as off, on/off parse, anything else is refused naming the key", () => {
    const missing = parseAppConfig({});
    const empty = parseAppConfig({ EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "" });
    const on = parseAppConfig({ EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "on" });
    const off = parseAppConfig({ EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "off" });

    expect(appConfigKeys).toContain("EXPO_PUBLIC_WEB_STAY_LOGGED_IN");
    expect(webStayLoggedIn(missing)).toBe(false);
    expect(webStayLoggedIn(empty)).toBe(false);
    expect(webStayLoggedIn(on)).toBe(true);
    expect(webStayLoggedIn(off)).toBe(false);
    expect(on.EXPO_PUBLIC_WEB_STAY_LOGGED_IN).toBe("on");
    expect(() => parseAppConfig({ EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "yes" })).toThrow(
      /EXPO_PUBLIC_WEB_STAY_LOGGED_IN/,
    );
    expect(() => parseAppConfig({ EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "true" })).toThrow(
      /EXPO_PUBLIC_WEB_STAY_LOGGED_IN/,
    );
  });
});
