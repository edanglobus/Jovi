import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appConfigKeys, appEnvs } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { apiConfigKeys, configSummary, docsEnabled, loadConfig } from "./config";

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

  it("Given GOOGLE_MAPS_API_KEY, when the config loads, then it is kept; empty means not set", () => {
    expect(loadConfig({ GOOGLE_MAPS_API_KEY: "maps-key-value" }).GOOGLE_MAPS_API_KEY).toBe(
      "maps-key-value",
    );
    expect(loadConfig({ GOOGLE_MAPS_API_KEY: "" }).GOOGLE_MAPS_API_KEY).toBeUndefined();
  });

  it("Given the app config, when its names are read, then no Maps key ships in the phone or web build", () => {
    expect(appConfigKeys.filter((name) => /MAPS|GOOGLE/.test(name))).toEqual([]);
  });

  it("serves API docs only when API_DOCS is on", () => {
    expect(docsEnabled(loadConfig({}))).toBe(false);
    expect(docsEnabled(loadConfig({ NODE_ENV: "development" }))).toBe(false);
    expect(docsEnabled(loadConfig({ API_DOCS: "on" }))).toBe(true);
    expect(docsEnabled(loadConfig({ API_DOCS: "off" }))).toBe(false);
  });
});

const root = join(import.meta.dirname, "../../../..");
const exampleNames = () =>
  readFileSync(join(root, ".env.example"), "utf8")
    .split("\n")
    .map((line) => line.match(/^([A-Z][A-Z0-9_]*)=/)?.[1])
    .filter((name): name is string => Boolean(name));

describe("APP_ENV and clear errors", () => {
  it("Given no env, when the API config loads, then APP_ENV is local and fakes are on", () => {
    expect(loadConfig({})).toMatchObject({
      APP_ENV: "local",
      SMS_PROVIDER: "fake",
      PUSH_PROVIDER: "fake",
    });
  });

  it("Given APP_ENV set to dev, staging or prod, when the config loads, then it is kept", () => {
    for (const env of ["dev", "staging", "prod"]) {
      expect(loadConfig({ APP_ENV: env }).APP_ENV).toBe(env);
    }
  });

  it("Given an unknown APP_ENV, when the config loads, then it fails and the message names APP_ENV", () => {
    expect(() => loadConfig({ APP_ENV: "production" })).toThrow(/APP_ENV/);
  });

  it("Given a bad value in a secret variable, when the config loads, then the message names the variable but never shows its value", () => {
    const secret = "mysql://jovi_api:hunter2@db/jovi";
    expect(() => loadConfig({ DATABASE_URL: secret })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: secret })).not.toThrow(/hunter2/);
  });

  it("Given a loaded config, when its summary is logged, then it has APP_ENV and which features are on, and no url, key or secret", () => {
    const config = loadConfig({
      APP_ENV: "dev",
      SUPABASE_URL: "https://abc.supabase.co",
      DATABASE_URL: "postgresql://jovi_api:hunter2@db:6543/postgres",
      SENTRY_DSN: "https://key@sentry.io/1",
      API_DOCS: "on",
      GOOGLE_MAPS_API_KEY: "maps-key-value",
    });
    const summary = configSummary(config);
    expect(summary).toEqual({
      appEnv: "dev",
      auth: true,
      database: true,
      docs: true,
      sms: "fake",
      push: "fake",
      maps: true,
    });
    expect(JSON.stringify(summary)).not.toMatch(/hunter2|supabase\.co|sentry\.io|maps-key-value/);
  });
});

describe("one list, same names", () => {
  it("Given .env.example, when its names are compared with the API schema, then every non EXPO_PUBLIC_ name is in the API schema and the other way round", () => {
    const names = exampleNames().filter((name) => !name.startsWith("EXPO_PUBLIC_"));
    expect([...names].sort()).toEqual([...apiConfigKeys].sort());
  });

  it("Given .env.example, when its names are compared with the app schema, then every EXPO_PUBLIC_ name is in the app schema and the other way round", () => {
    const names = exampleNames().filter((name) => name.startsWith("EXPO_PUBLIC_"));
    expect([...names].sort()).toEqual([...appConfigKeys].sort());
  });

  it("Given the Terraform stack, when its API env names are read, then each one is a name the API schema knows", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const names = [...envBlock.matchAll(/^\s+([A-Z][A-Z0-9_]*)\s+=/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => !apiConfigKeys.includes(name as never))).toEqual([]);
  });

  it("Given each Terraform environment file, when its secret env names are read (commented ones too), then each one is a name the API schema knows", () => {
    const envs = join(root, "infra/terraform/envs");
    const names: string[] = [];
    for (const file of readdirSync(envs).filter((name) => name.endsWith(".tfvars"))) {
      const text = readFileSync(join(envs, file), "utf8");
      const block = text.match(/secret_env\s*=\s*\{([\s\S]*?)\}/)?.[1] ?? "";
      for (const m of block.matchAll(/^[\s#]*([A-Z][A-Z0-9_]*)\s*=/gm)) names.push(m[1] as string);
    }
    // At least one file names its secrets, so a broken pattern can't pass by finding none.
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => !apiConfigKeys.includes(name as never))).toEqual([]);
  });

  it("Given each Terraform environment file, when its environment is read, then it is an APP_ENV value", () => {
    const envs = join(root, "infra/terraform/envs");
    const files = readdirSync(envs).filter((file) => file.endsWith(".tfvars"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const env = readFileSync(join(envs, file), "utf8").match(
        /^environment\s*=\s*"([^"]+)"/m,
      )?.[1];
      expect(appEnvs).toContain(env);
    }
  });
});
