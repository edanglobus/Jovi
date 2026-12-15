import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appConfigKeys, appEnvs } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { apiConfigKeys, configSummary, docsEnabled, loadConfig } from "./config";

// Required since B42: every other test starts from these two.
const required = { TRUSTED_PROXY_COUNT: "1", LIMITS_HMAC_SECRET: "l".repeat(32) };

describe("loadConfig", () => {
  it("uses safe defaults for local dev", () => {
    const config = loadConfig(required);

    expect(config).toMatchObject({ NODE_ENV: "development", PORT: 8080, SMS_PROVIDER: "fake" });
  });

  it("fails fast on an unknown SMS provider", () => {
    expect(() => loadConfig({ ...required, SMS_PROVIDER: "carrier-pigeon" })).toThrow();
  });

  it("treats empty values from .env.example as not set", () => {
    const config = loadConfig({ ...required, SENTRY_DSN: "", GCP_PROJECT_ID: "" });

    expect(config.SENTRY_DSN).toBeUndefined();
    expect(config.GCP_PROJECT_ID).toBeUndefined();
  });

  it("reads the Supabase project URL without a trailing slash", () => {
    expect(loadConfig({ ...required, SUPABASE_URL: "https://abc.supabase.co/" }).SUPABASE_URL).toBe(
      "https://abc.supabase.co",
    );
    expect(loadConfig({ ...required, SUPABASE_URL: "" }).SUPABASE_URL).toBeUndefined();
    expect(() => loadConfig({ ...required, SUPABASE_URL: "not a url" })).toThrow();
  });

  it("reads a Postgres DATABASE_URL and refuses any other kind of url", () => {
    const url = "postgresql://jovi_api:secret@127.0.0.1:6543/postgres";
    expect(loadConfig({ ...required, DATABASE_URL: url }).DATABASE_URL).toBe(url);
    expect(
      loadConfig({ ...required, DATABASE_URL: "postgres://localhost/jovi" }).DATABASE_URL,
    ).toBeDefined();
    expect(loadConfig({ ...required, DATABASE_URL: "" }).DATABASE_URL).toBeUndefined();
    expect(() => loadConfig({ ...required, DATABASE_URL: "https://example.com" })).toThrow();
  });

  it("Given GOOGLE_MAPS_API_KEY, when the config loads, then it is kept; empty means not set", () => {
    expect(
      loadConfig({ ...required, GOOGLE_MAPS_API_KEY: "maps-key-value" }).GOOGLE_MAPS_API_KEY,
    ).toBe("maps-key-value");
    expect(
      loadConfig({ ...required, GOOGLE_MAPS_API_KEY: "" }).GOOGLE_MAPS_API_KEY,
    ).toBeUndefined();
  });

  it("Given the app config, when its names are read, then no Maps key ships in the phone or web build", () => {
    expect(appConfigKeys.filter((name) => /MAPS|GOOGLE/.test(name))).toEqual([]);
  });

  it("serves API docs only when API_DOCS is on", () => {
    expect(docsEnabled(loadConfig(required))).toBe(false);
    expect(docsEnabled(loadConfig({ ...required, NODE_ENV: "development" }))).toBe(false);
    expect(docsEnabled(loadConfig({ ...required, API_DOCS: "on" }))).toBe(true);
    expect(docsEnabled(loadConfig({ ...required, API_DOCS: "off" }))).toBe(false);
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
    expect(loadConfig(required)).toMatchObject({
      APP_ENV: "local",
      SMS_PROVIDER: "fake",
      PUSH_PROVIDER: "fake",
    });
  });

  it("Given APP_ENV set to dev, staging or prod, when the config loads, then it is kept", () => {
    for (const env of ["dev", "staging", "prod"]) {
      expect(loadConfig({ ...required, APP_ENV: env, GOOGLE_MAPS_API_KEY: "k" }).APP_ENV).toBe(env);
    }
  });

  it("Given APP_ENV staging or prod and no GOOGLE_MAPS_API_KEY, when the config loads, then it fails naming GOOGLE_MAPS_API_KEY", () => {
    for (const env of ["staging", "prod"]) {
      expect(() => loadConfig({ ...required, APP_ENV: env })).toThrow(/GOOGLE_MAPS_API_KEY/);
    }
  });

  it("Given APP_ENV local, dev or not set and no GOOGLE_MAPS_API_KEY, when the config loads, then it starts (the fake answers)", () => {
    for (const env of ["local", "dev", undefined]) {
      expect(loadConfig({ ...required, APP_ENV: env }).GOOGLE_MAPS_API_KEY).toBeUndefined();
    }
  });

  it("Given an unknown APP_ENV, when the config loads, then it fails and the message names APP_ENV", () => {
    expect(() => loadConfig({ ...required, APP_ENV: "production" })).toThrow(/APP_ENV/);
  });

  it("Given a bad value in a secret variable, when the config loads, then the message names the variable but never shows its value", () => {
    const secret = "mysql://jovi_api:hunter2@db/jovi";
    expect(() => loadConfig({ ...required, DATABASE_URL: secret })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...required, DATABASE_URL: secret })).not.toThrow(/hunter2/);
  });

  it("Given a loaded config, when its summary is logged, then it has APP_ENV and which features are on, and no url, key or secret", () => {
    const config = loadConfig({
      ...required,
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
      email: "fake",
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

describe("sms code limits config (B42)", () => {
  const base = { TRUSTED_PROXY_COUNT: "1", LIMITS_HMAC_SECRET: "l".repeat(32) };

  it("given env without TRUSTED_PROXY_COUNT or without LIMITS_HMAC_SECRET (or shorter than 32 characters), when config loads, then it fails and names the variable, never its value", () => {
    const short = "short-secret-hunter2";

    const noCount = () => loadConfig({ LIMITS_HMAC_SECRET: base.LIMITS_HMAC_SECRET });
    const noSecret = () => loadConfig({ TRUSTED_PROXY_COUNT: "1" });
    const shortSecret = () => loadConfig({ ...base, LIMITS_HMAC_SECRET: short });

    expect(loadConfig(base)).toMatchObject({ TRUSTED_PROXY_COUNT: 1 });
    expect(noCount).toThrow(/TRUSTED_PROXY_COUNT/);
    expect(noSecret).toThrow(/LIMITS_HMAC_SECRET/);
    expect(shortSecret).toThrow(/LIMITS_HMAC_SECRET/);
    expect(shortSecret).not.toThrow(/hunter2/);
  });

  it("given .env.example and Terraform, when compared with the API schema, then TRUSTED_PROXY_COUNT, LIMITS_HMAC_SECRET and SUPABASE_SECRET_KEY are in all of them (the secrets as secret_env)", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const envs = join(root, "infra/terraform/envs");
    const secretBlocks = readdirSync(envs)
      .filter((file) => file.endsWith(".tfvars"))
      .map(
        (file) =>
          readFileSync(join(envs, file), "utf8").match(/secret_env\s*=\s*\{([\s\S]*?)\}/)?.[1] ??
          "",
      );

    const names = ["TRUSTED_PROXY_COUNT", "LIMITS_HMAC_SECRET", "SUPABASE_SECRET_KEY"];
    const secretNames = (block: string) =>
      [...block.matchAll(/^[\s#]*([A-Z][A-Z0-9_]*)\s*=/gm)].map((m) => m[1]);

    for (const name of names) {
      expect(apiConfigKeys).toContain(name);
      expect(exampleNames()).toContain(name);
    }
    expect(envBlock).toMatch(/^\s+TRUSTED_PROXY_COUNT\s+=/m);
    expect(secretBlocks.length).toBeGreaterThan(0);
    for (const block of secretBlocks) {
      expect(secretNames(block)).toEqual(
        expect.arrayContaining(["LIMITS_HMAC_SECRET", "SUPABASE_SECRET_KEY"]),
      );
    }
  });
});

describe("email config (B123)", () => {
  const resend = {
    EMAIL_PROVIDER: "resend",
    EMAIL_API_KEY: "re_secretkey123",
    EMAIL_FROM: "Jovi <jobs@mail.example.com>",
  };

  it("Given EMAIL_PROVIDER=postmark, when config loads, then it fails naming EMAIL_PROVIDER", () => {
    expect(() => loadConfig({ ...required, EMAIL_PROVIDER: "postmark" })).toThrow(/EMAIL_PROVIDER/);
  });

  it("Given EMAIL_PROVIDER=resend and no EMAIL_API_KEY, when config loads, then it fails naming EMAIL_API_KEY", () => {
    expect(() => loadConfig({ ...required, ...resend, EMAIL_API_KEY: undefined })).toThrow(
      /EMAIL_API_KEY/,
    );
  });

  it("Given EMAIL_PROVIDER=resend and no EMAIL_FROM, when config loads, then it fails naming EMAIL_FROM", () => {
    expect(() => loadConfig({ ...required, ...resend, EMAIL_FROM: undefined })).toThrow(
      /EMAIL_FROM/,
    );
  });

  it("Given an EMAIL_API_KEY that does not start with re_, when config loads, then it fails naming EMAIL_API_KEY and the message does not contain the value", () => {
    const run = () => loadConfig({ ...required, ...resend, EMAIL_API_KEY: "sk_wrongvalue99" });

    expect(run).toThrow(/EMAIL_API_KEY/);
    expect(run).not.toThrow(/sk_wrongvalue99/);
  });

  it("Given an EMAIL_FROM that is not a@b.c or Name <a@b.c>, when config loads, then it fails naming EMAIL_FROM", () => {
    for (const bad of [
      "not-an-address",
      "Name <nope>",
      "a@b",
      "Jovi\r\nBcc: x@y.z <jobs@mail.example.com>",
      "Jovi\n <jobs@mail.example.com>",
    ]) {
      expect(() => loadConfig({ ...required, ...resend, EMAIL_FROM: bad })).toThrow(/EMAIL_FROM/);
    }
    expect(loadConfig({ ...required, ...resend, EMAIL_FROM: "a@b.co" }).EMAIL_FROM).toBe("a@b.co");
  });

  it("Given EMAIL_API_KEY= and EMAIL_FROM= empty as in .env.example, when config loads with the fake, then they are not set and it loads", () => {
    const config = loadConfig({
      ...required,
      EMAIL_PROVIDER: "fake",
      EMAIL_API_KEY: "",
      EMAIL_FROM: "",
    });

    expect(config.EMAIL_API_KEY).toBeUndefined();
    expect(config.EMAIL_FROM).toBeUndefined();
  });

  it("Given a valid resend config, when configSummary runs, then it shows email resend and no key or sender value", () => {
    const summary = configSummary(loadConfig({ ...required, ...resend }));

    expect(summary).toMatchObject({ email: "resend" });
    expect(JSON.stringify(summary)).not.toContain("re_secretkey123");
    expect(JSON.stringify(summary)).not.toContain("mail.example.com");
  });

  it("Given .env.example and the Terraform stack, when names are compared with the API schema, then EMAIL_PROVIDER, EMAIL_API_KEY and EMAIL_FROM match", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const envs = join(root, "infra/terraform/envs");
    const files = readdirSync(envs).filter((file) => file.endsWith(".tfvars"));
    const names = ["EMAIL_PROVIDER", "EMAIL_API_KEY", "EMAIL_FROM"];

    for (const name of names) {
      expect(apiConfigKeys).toContain(name);
      expect(exampleNames()).toContain(name);
    }
    expect(envBlock).toMatch(/^\s+EMAIL_PROVIDER\s+=/m);
    expect(envBlock).toMatch(/^\s+EMAIL_FROM\s+=/m);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const block =
        readFileSync(join(envs, file), "utf8").match(/secret_env\s*=\s*\{([\s\S]*?)\}/)?.[1] ?? "";
      expect(block).toMatch(/^[\s#]*EMAIL_API_KEY\s*=/m);
    }
  });
});

// B118: rotation and reuse back the remembered web session.
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
describe("Supabase refresh token rotation (B118)", () => {
  it("Given infra/terraform/modules/supabase-project/main.tf, when its auth settings are read, then refresh_token_rotation_enabled = true and security_refresh_token_reuse_interval = 10", () => {
    const module = readFileSync(
      join(root, "infra/terraform/modules/supabase-project/main.tf"),
      "utf8",
    );

    const rotation = module.match(/^\s*refresh_token_rotation_enabled\s*=\s*(\S+)/m)?.[1];
    const reuse = module.match(/^\s*security_refresh_token_reuse_interval\s*=\s*(\S+)/m)?.[1];

    expect(rotation).toBe("true");
    expect(reuse).toBe("10");
  });
});
