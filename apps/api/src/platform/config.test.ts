import { describe, expect, it } from "vitest";
import { docsEnabled, loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses safe defaults for local dev", () => {
    const config = loadConfig({});

    expect(config).toMatchObject({ NODE_ENV: "development", PORT: 8080, SMS_PROVIDER: "fake" });
  });

  it("fails fast on an unknown SMS provider", () => {
    expect(() => loadConfig({ SMS_PROVIDER: "carrier-pigeon" })).toThrow();
  });

  it("treats empty values from .env.example as not set", () => {
    const config = loadConfig({ SENTRY_DSN: "", GCP_PROJECT_ID: "" });

    expect(config.SENTRY_DSN).toBeUndefined();
    expect(config.GCP_PROJECT_ID).toBeUndefined();
  });

  it("reads the Supabase project URL without a trailing slash", () => {
    expect(loadConfig({ SUPABASE_URL: "https://abc.supabase.co/" }).SUPABASE_URL).toBe(
      "https://abc.supabase.co",
    );
    expect(loadConfig({ SUPABASE_URL: "" }).SUPABASE_URL).toBeUndefined();
    expect(() => loadConfig({ SUPABASE_URL: "not a url" })).toThrow();
  });

  it("serves API docs outside production unless API_DOCS says otherwise", () => {
    expect(docsEnabled(loadConfig({}))).toBe(true);
    expect(docsEnabled(loadConfig({ NODE_ENV: "production" }))).toBe(false);
    expect(docsEnabled(loadConfig({ NODE_ENV: "production", API_DOCS: "on" }))).toBe(true);
    expect(docsEnabled(loadConfig({ API_DOCS: "off" }))).toBe(false);
  });
});
