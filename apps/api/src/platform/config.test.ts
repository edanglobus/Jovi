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

  it("reads a Postgres DATABASE_URL and refuses any other kind of url", () => {
    const url = "postgresql://jovi_api:secret@127.0.0.1:6543/postgres";
    expect(loadConfig({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
    expect(loadConfig({ DATABASE_URL: "postgres://localhost/jovi" }).DATABASE_URL).toBeDefined();
    expect(loadConfig({ DATABASE_URL: "" }).DATABASE_URL).toBeUndefined();
    expect(() => loadConfig({ DATABASE_URL: "https://example.com" })).toThrow();
  });

  it("serves API docs only when API_DOCS is on", () => {
    expect(docsEnabled(loadConfig({}))).toBe(false);
    expect(docsEnabled(loadConfig({ NODE_ENV: "development" }))).toBe(false);
    expect(docsEnabled(loadConfig({ API_DOCS: "on" }))).toBe(true);
    expect(docsEnabled(loadConfig({ API_DOCS: "off" }))).toBe(false);
  });
});
