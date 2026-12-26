import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appConfigKeys, appEnvs } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  apiConfigKeys,
  configSummary,
  docsEnabled,
  emailLinks,
  loadConfig,
  realAddress,
  warnPooler,
} from "./config";
import type { LogFields, Logger } from "./logger";
import { realVendors } from "./testing/cloud-env";

// Required since B42 (B37 adds the reserved-names secret): every other test starts from these.
const required = {
  TRUSTED_PROXY_COUNT: "1",
  LIMITS_HMAC_SECRET: "l".repeat(32),
  RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
};

describe("loadConfig", () => {
  it("uses safe defaults for local dev", () => {
    const config = loadConfig(required);

    expect(config).toMatchObject({ NODE_ENV: "development", PORT: 8080, SMS_PROVIDER: "fake" });
  });

  it("fails fast on an unknown SMS provider", () => {
    expect(() => loadConfig({ ...required, SMS_PROVIDER: "carrier-pigeon" })).toThrow();
  });

  // Spec: agent-os/specs/2026-12-26-0300-edit-whole-job (B628)
  it("Given a copy of .env.example as it is, then the settings load", () => {
    const lines = readFileSync(new URL("../../../../.env.example", import.meta.url), "utf8")
      .split("\n")
      .filter((line) => /^[A-Z_]+=/.test(line));
    const env = Object.fromEntries(
      lines.map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
    );

    expect(loadConfig(env)).toMatchObject({ APP_ENV: "local", WEB_STAY_LOGGED_IN: "off" });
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

  // B132 (spec 2026-12-15-0510-login-without-sms): the leaked-password check behind its port.
  it("Given LEAKED_PASSWORDS_PROVIDER not set, pwnedpasswords or anything else, when config loads, then it is fake, kept, or fails naming LEAKED_PASSWORDS_PROVIDER", () => {
    expect(loadConfig(required).LEAKED_PASSWORDS_PROVIDER).toBe("fake");
    expect(
      loadConfig({ ...required, LEAKED_PASSWORDS_PROVIDER: "pwnedpasswords" })
        .LEAKED_PASSWORDS_PROVIDER,
    ).toBe("pwnedpasswords");
    expect(() => loadConfig({ ...required, LEAKED_PASSWORDS_PROVIDER: "hibp" })).toThrow(
      /LEAKED_PASSWORDS_PROVIDER/,
    );
  });

  it("Given APP_ENV set to dev, staging or prod, when the config loads, then it is kept", () => {
    for (const env of ["dev", "staging", "prod"]) {
      expect(loadConfig({ ...required, ...realVendors, APP_ENV: env }).APP_ENV).toBe(env);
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

  // Spec: agent-os/specs/2026-12-26-2030-integration-safety
  it("Given APP_ENV staging or prod and EMAIL_PROVIDER, PUSH_PROVIDER or LEAKED_PASSWORDS_PROVIDER fake or not set, when the config loads, then it fails naming each one", () => {
    const names = ["EMAIL_PROVIDER", "PUSH_PROVIDER", "LEAKED_PASSWORDS_PROVIDER"] as const;
    for (const env of ["staging", "prod"]) {
      for (const name of names) {
        for (const value of ["fake", undefined]) {
          const start = () =>
            loadConfig({ ...required, ...realVendors, APP_ENV: env, [name]: value });
          expect(start).toThrow(new RegExp(name));
        }
      }
      const noVendors = Object.fromEntries(names.map((name) => [name, "fake"]));
      expect(() => loadConfig({ ...required, ...realVendors, ...noVendors, APP_ENV: env })).toThrow(
        new RegExp([...names].sort().join(".*")),
      );
    }
  });

  it("Given APP_ENV local or dev and only fakes, when the config loads, then it starts", () => {
    for (const env of ["local", "dev"]) {
      expect(loadConfig({ ...required, APP_ENV: env })).toMatchObject({
        EMAIL_PROVIDER: "fake",
        PUSH_PROVIDER: "fake",
        LEAKED_PASSWORDS_PROVIDER: "fake",
      });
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
      DATABASE_URL:
        "postgresql://jovi_api:hunter2@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
      SENTRY_DSN: "https://key@sentry.io/1",
      API_DOCS: "on",
      GOOGLE_MAPS_API_KEY: "maps-key-value",
      CONNECTIONS_KEY: `k1:${"sealing-key-value".repeat(2)}`,
      INTEGRATIONS_OFF: "quo",
    });
    const summary = configSummary(config);
    expect(summary).toEqual({
      appEnv: "dev",
      auth: true,
      database: true,
      docs: true,
      sms: "fake",
      leakedPasswords: "fake",
      push: "fake",
      email: "fake",
      emailLinkSecret: false,
      publicApiUrl: false,
      supportEmail: false,
      maps: true,
      connectionsKey: true,
      integrationsOff: "quo",
      web: false,
      pooler: "transaction",
      poolSize: 5,
      rateLimits: "postgres",
    });
    expect(JSON.stringify(summary)).not.toMatch(
      /hunter2|supabase\.co|aws-0|sentry\.io|maps-key-value|sealing-key/,
    );
  });
});

describe("CONNECTIONS_KEY", () => {
  const secret = "a".repeat(32);
  const load = (key: string) => () => loadConfig({ ...required, CONNECTIONS_KEY: key });

  it("Given one or more id:secret keys, when the API starts, then it takes them", () => {
    expect(load(`k1:${secret}`)).not.toThrow();
    expect(load(`k2:${secret},k1:${secret}`)).not.toThrow();
  });

  it.each(["short:abc", secret, `k1:${secret},k1:${"b".repeat(32)}`, `k1:${secret},`])(
    "Given a bad list, when the API starts, then it stops and doesn't print it",
    (key) => {
      expect(load(key)).toThrow("CONNECTIONS_KEY");
      expect(load(key)).not.toThrow(secret);
    },
  );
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
  const base = {
    TRUSTED_PROXY_COUNT: "1",
    LIMITS_HMAC_SECRET: "l".repeat(32),
    RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
  };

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

// B37 acceptance: the HMAC secrets of password login. Spec: agent-os/specs/2026-12-13-0840-login
// ("Email or username and password API" lines 1 and 2), shape 2026-12-15-0510 "B37 build".
describe("password login config (B37)", () => {
  const both = {
    TRUSTED_PROXY_COUNT: "1",
    LIMITS_HMAC_SECRET: "l".repeat(32),
    RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
  };

  it("Given the lockout HMAC secret is unset, when the API starts, then it refuses to start", () => {
    const { LIMITS_HMAC_SECRET: _unset, ...noLockoutSecret } = both;

    const start = () => loadConfig(noLockoutSecret);

    expect(start).toThrow(/LIMITS_HMAC_SECRET/);
  });

  it("Given the reserved-names HMAC secret is unset, when the API starts, then it refuses to start", () => {
    const { RESERVED_NAMES_HMAC_SECRET: _unset, ...noReservedSecret } = both;
    const short = "short-reserved-hunter2";

    const unset = () => loadConfig(noReservedSecret);
    const shortSecret = () => loadConfig({ ...both, RESERVED_NAMES_HMAC_SECRET: short });

    expect(unset).toThrow(/RESERVED_NAMES_HMAC_SECRET/);
    expect(shortSecret).toThrow(/RESERVED_NAMES_HMAC_SECRET/);
    expect(shortSecret).not.toThrow(/hunter2/);
    expect(loadConfig(both)).toMatchObject({ RESERVED_NAMES_HMAC_SECRET: "r".repeat(32) });
    expect(apiConfigKeys).toContain("RESERVED_NAMES_HMAC_SECRET");
    expect(exampleNames()).toContain("RESERVED_NAMES_HMAC_SECRET");
  });
});

describe("email config (B123)", () => {
  const resend = {
    EMAIL_PROVIDER: "resend",
    EMAIL_API_KEY: "re_secretkey123",
    EMAIL_FROM: "Jovi <jobs@mail.example.com>",
    // Required with resend since B125 (unsubscribe links).
    EMAIL_LINK_SECRET: "link-secret-0123456789abcdef-0123456789",
    PUBLIC_API_URL: "https://api.example.com",
    // Required with resend since B327 (feedback to support).
    SUPPORT_EMAIL: "support@jovi.test",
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

// B125: the unsubscribe link key and the public base URL of the API.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
describe("email link config (B125)", () => {
  const resend = {
    EMAIL_PROVIDER: "resend",
    EMAIL_API_KEY: "re_secretkey123",
    EMAIL_FROM: "Jovi <jobs@mail.example.com>",
    EMAIL_LINK_SECRET: "link-secret-0123456789abcdef-0123456789",
    PUBLIC_API_URL: "https://api.example.com",
    // Required with resend since B327 (feedback to support).
    SUPPORT_EMAIL: "support@jovi.test",
  };

  it("Given EMAIL_PROVIDER=resend and no EMAIL_LINK_SECRET, when config loads, then it fails naming EMAIL_LINK_SECRET", () => {
    const run = () => loadConfig({ ...required, ...resend, EMAIL_LINK_SECRET: undefined });

    expect(run).toThrow(/EMAIL_LINK_SECRET/);
  });

  it("Given EMAIL_PROVIDER=resend and no PUBLIC_API_URL, when config loads, then it fails naming PUBLIC_API_URL", () => {
    const run = () => loadConfig({ ...required, ...resend, PUBLIC_API_URL: undefined });

    expect(run).toThrow(/PUBLIC_API_URL/);
  });

  it("Given an EMAIL_LINK_SECRET under 32 characters, when config loads, then it fails naming EMAIL_LINK_SECRET and the message does not contain the value", () => {
    const run = () => loadConfig({ ...required, EMAIL_LINK_SECRET: "short-link-hunter2" });

    expect(run).toThrow(/EMAIL_LINK_SECRET/);
    expect(run).not.toThrow(/hunter2/);
  });

  it("Given no EMAIL_LINK_SECRET, when emailLinks runs twice, then local and dev get a fresh random 64 hex key each time, never a fixed string in code, and staging and prod don't start", () => {
    for (const APP_ENV of ["staging", "prod"])
      expect(() =>
        loadConfig({ ...required, ...realVendors, APP_ENV, EMAIL_LINK_SECRET: "" }),
      ).toThrow(/EMAIL_LINK_SECRET/);
    for (const APP_ENV of ["local", "dev"]) {
      const config = loadConfig({ ...required, APP_ENV });
      const first = emailLinks(config).secret;
      const second = emailLinks(config).secret;

      expect(first).toMatch(/^[0-9a-f]{64}$/);
      expect(second).not.toBe(first);
    }
  });

  it("Given an EMAIL_LINK_SECRET, when emailLinks runs, then it uses that key", () => {
    const secret = "link-secret-0123456789abcdef-0123456789";

    expect(emailLinks(loadConfig({ ...required, EMAIL_LINK_SECRET: secret })).secret).toBe(secret);
  });

  // B478: an invite link leaves the owner's own phone, so the placeholder must never be in it.
  it("Given no PUBLIC_API_URL, when the real address is read, then it is null, never the fake's placeholder", () => {
    const url = "https://api.example.com";

    expect(realAddress(emailLinks(loadConfig(required)))).toBeNull();
    expect(realAddress(emailLinks(loadConfig({ ...required, PUBLIC_API_URL: url })))).toBe(url);
  });

  it("Given a PUBLIC_API_URL that is not https, when config loads, then it fails naming PUBLIC_API_URL", () => {
    for (const bad of ["http://api.example.com", "api.example.com", "ftp://api.example.com"]) {
      const run = () => loadConfig({ ...required, PUBLIC_API_URL: bad });

      expect(run).toThrow(/PUBLIC_API_URL/);
    }
  });

  it("Given .env.example and the Terraform stack, when names are compared with the API schema, then EMAIL_LINK_SECRET and PUBLIC_API_URL match (existing drift tests stay green)", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const envs = join(root, "infra/terraform/envs");
    const files = readdirSync(envs).filter((file) => file.endsWith(".tfvars"));

    for (const name of ["EMAIL_LINK_SECRET", "PUBLIC_API_URL"]) {
      expect(apiConfigKeys).toContain(name);
      expect(exampleNames()).toContain(name);
    }
    expect(envBlock).toMatch(/^\s+PUBLIC_API_URL\s+=/m);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const block =
        readFileSync(join(envs, file), "utf8").match(/secret_env\s*=\s*\{([\s\S]*?)\}/)?.[1] ?? "";
      expect(block).toMatch(/^[\s#]*EMAIL_LINK_SECRET\s*=/m);
    }
  });
});

// B82 on dev: address autocomplete needs the Maps key on the hosted API, read from Secret Manager.
// Spec: agent-os/specs/2026-12-15-0156-address-autocomplete (ADR 0019)
describe("Maps key on hosted dev (B82)", () => {
  it("Given Terraform, when the secret containers and dev's secret_env are read, then google-maps-api-key is a container and dev mounts it as GOOGLE_MAPS_API_KEY", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const dev = readFileSync(join(root, "infra/terraform/envs/dev.tfvars"), "utf8");
    const names = stack.match(/secret_names\s*=\s*\[([\s\S]*?)\]/)?.[1] ?? "";
    const block = dev.match(/secret_env\s*=\s*\{([\s\S]*?)\}/)?.[1] ?? "";

    expect(names).toMatch(/^\s*"google-maps-api-key"/m);
    expect(block).toMatch(/^\s*GOOGLE_MAPS_API_KEY\s*=\s*"google-maps-api-key"/m);
  });
});

// The pilot runs on dev, so its photos, logos and invoice PDFs need the real Storage.
// Spec: agent-os/specs/2026-12-26-2030-integration-safety
describe("File storage on hosted dev (B203)", () => {
  it("Given Terraform, when the API env and dev's values are read, then STORAGE_PROVIDER comes from `storage_provider` and dev sets supabase", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const dev = readFileSync(join(root, "infra/terraform/envs/dev.tfvars"), "utf8");

    expect(stack).toMatch(/^\s+STORAGE_PROVIDER\s*=\s*var\.api\.storage_provider$/m);
    expect(dev).toMatch(/^\s+storage_provider\s*=\s*"supabase"/m);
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

// The login hook puts businesses and permissions in every token (B04). Set by Terraform so a new
// environment can't miss it (dev us-east-1 did, 2026-12-21). Spec: agent-os/specs/2026-12-12-1915-auth-middleware
describe("Supabase access token hook (B04)", () => {
  it("Given infra/terraform/modules/supabase-project/main.tf, when its auth settings are read, then the custom access token hook is on and points at identity.custom_access_token_hook", () => {
    const module = readFileSync(
      join(root, "infra/terraform/modules/supabase-project/main.tf"),
      "utf8",
    );

    const enabled = module.match(/^\s*hook_custom_access_token_enabled\s*=\s*(\S+)/m)?.[1];
    const uri = module.match(/^\s*hook_custom_access_token_uri\s*=\s*"([^"]+)"/m)?.[1];

    expect(enabled).toBe("true");
    expect(uri).toBe("pg-functions://postgres/identity/custom_access_token_hook");
  });
});

// B175: pool size, pooler mode, pool budget. Spec: agent-os/specs/2026-12-15-1630-db-connections
describe("DB connections (B175)", () => {
  const stackEnvNames = () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    return [...envBlock.matchAll(/^\s+([A-Z][A-Z0-9_]*)\s+=/gm)].map((m) => m[1]);
  };
  const withUrl = (url: string | undefined, env: Record<string, string> = {}) =>
    loadConfig({ ...required, ...env, ...(url === undefined ? {} : { DATABASE_URL: url }) });
  const captureLogger = () => {
    const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
    const at =
      (level: string) =>
      (message: string, fields?: LogFields): void => {
        lines.push({ level, message, fields });
      };
    const logger: Logger = {
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      fatal: at("fatal"),
      child: () => logger,
    };
    return { logger, lines };
  };

  it("Given no DB_MAX_CONNECTIONS, when the API config loads, then the pool size is 5", () => {
    const config = loadConfig(required);

    expect(config).toMatchObject({ DB_MAX_CONNECTIONS: 5 });
  });

  it("Given DB_MAX_CONNECTIONS=8, when the API config loads, then the pool size is 8", () => {
    const config = loadConfig({ ...required, DB_MAX_CONNECTIONS: "8" });

    expect(config).toMatchObject({ DB_MAX_CONNECTIONS: 8 });
  });

  it('Given DB_MAX_CONNECTIONS of 0, 51, 2.5 or "many", when the API config loads, then it fails and the message names DB_MAX_CONNECTIONS', () => {
    for (const bad of ["0", "51", "2.5", "many"]) {
      const run = () => loadConfig({ ...required, DB_MAX_CONNECTIONS: bad });

      expect(run).toThrow(/DB_MAX_CONNECTIONS/);
    }
  });

  it("Given .env.example, when its names are compared with the API schema, then DB_MAX_CONNECTIONS is in both (existing drift test)", () => {
    expect(apiConfigKeys).toContain("DB_MAX_CONNECTIONS");
    expect(exampleNames()).toContain("DB_MAX_CONNECTIONS");
  });

  it("Given the Terraform stack, when its API env names are read, then DB_MAX_CONNECTIONS is one of them and the schema knows it", () => {
    const names = stackEnvNames();

    expect(names).toContain("DB_MAX_CONNECTIONS");
    expect(apiConfigKeys).toContain("DB_MAX_CONNECTIONS");
  });

  it('Given a DATABASE_URL on a pooler.supabase.com host and port 6543, when the config summary is made, then the pooler is "transaction"', () => {
    const config = withUrl(
      "postgresql://jovi_api.ref:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
    );

    expect(configSummary(config)).toMatchObject({ pooler: "transaction" });
  });

  it('Given a DATABASE_URL on port 6543 but not a pooler.supabase.com host, when the config summary is made, then the pooler is "direct"', () => {
    const config = withUrl("postgresql://jovi_api:pw@db.example.internal:6543/postgres");

    expect(configSummary(config)).toMatchObject({ pooler: "direct" });
  });

  it('Given a DATABASE_URL on a pooler.supabase.com host and port 5432, when the config summary is made, then the pooler is "session"', () => {
    const config = withUrl(
      "postgresql://jovi_api.ref:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
    );

    expect(configSummary(config)).toMatchObject({ pooler: "session" });
  });

  it('Given a DATABASE_URL on another host with no port, when the config summary is made, then the pooler is "direct"', () => {
    const config = withUrl("postgresql://jovi_api:pw@db.abcdef.supabase.co/postgres");

    expect(configSummary(config)).toMatchObject({ pooler: "direct" });
  });

  it('Given no DATABASE_URL, when the config summary is made, then the pooler is "none"', () => {
    const config = withUrl(undefined);

    expect(configSummary(config)).toMatchObject({ pooler: "none" });
  });

  it("Given any DATABASE_URL, when the config summary is made, then it has the pooler mode and pool size and never the url, user, password or host", () => {
    const urls = [
      "postgresql://secretuser:hunter2@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
      "postgresql://secretuser:hunter2@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
      "postgres://secretuser:hunter2@db.secrethost.example:5433/postgres",
    ];

    for (const url of urls) {
      const summary = configSummary(withUrl(url, { DB_MAX_CONNECTIONS: "7" }));

      expect(summary).toMatchObject({ pooler: expect.any(String), poolSize: 7 });
      expect(JSON.stringify(summary)).not.toMatch(
        /secretuser|hunter2|pooler\.supabase\.com|secrethost|postgres:\/\//,
      );
    }
  });

  it('Given APP_ENV dev, staging or prod and a pooler other than "transaction", when the API starts, then it logs a warning that names DATABASE_URL and the transaction pooler, and still starts', () => {
    const urls = [
      "postgresql://u:hunter2@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
      "postgresql://u:hunter2@db.abcdef.supabase.co/postgres",
    ];

    for (const env of ["dev", "staging", "prod"]) {
      for (const url of urls) {
        const { logger, lines } = captureLogger();
        const config = withUrl(url, { ...realVendors, APP_ENV: env });

        expect(() => warnPooler(config, logger)).not.toThrow();

        const warnings = lines.filter((line) => line.level === "warn");
        expect(warnings).toHaveLength(1);
        expect(warnings[0]?.message).toMatch(/DATABASE_URL/);
        expect(warnings[0]?.message).toMatch(/transaction pooler/);
        expect(JSON.stringify(warnings)).not.toMatch(/hunter2|supabase\.co|supabase\.com/);
      }
    }
  });

  it('Given APP_ENV local and a "direct" url, when the API starts, then no pooler warning is logged', () => {
    const { logger, lines } = captureLogger();
    const config = withUrl("postgres://postgres:postgres@127.0.0.1/postgres", {
      APP_ENV: "local",
    });

    warnPooler(config, logger);

    expect(configSummary(config)).toMatchObject({ pooler: "direct" });
    expect(lines.filter((line) => line.level === "warn")).toEqual([]);
  });
});

// Supavisor client limit per Supabase compute size (max client connections), from
// https://supabase.com/docs/guides/platform/compute-and-disk#compute-size
const poolerClientLimit: Record<string, number> = {
  nano: 200,
  micro: 200,
  small: 400,
  medium: 600,
  large: 800,
  xlarge: 1000,
  "2xlarge": 1500,
  "4xlarge": 3000,
  "8xlarge": 6000,
  "12xlarge": 9000,
  "16xlarge": 12000,
};

/** The stack default of a variable: `name = optional(number, N)` or a top-level `default`. */
const stackDefaults = () => {
  const text = readFileSync(join(root, "infra/terraform/stack/variables.tf"), "utf8");
  const optionalNumber = (name: string) => {
    const found = text.match(
      new RegExp(`^\\s*${name}\\s*=\\s*optional\\(number,\\s*(\\d+)\\)`, "m"),
    );
    if (!found) throw new Error(`No default for ${name} in stack/variables.tf`);
    return Number(found[1]);
  };
  const size = text.match(
    /variable "supabase_instance_size" \{[\s\S]*?default\s*=\s*"([^"]+)"/,
  )?.[1];
  if (!size) throw new Error("No default for supabase_instance_size in stack/variables.tf");
  return {
    max_instances: optionalNumber("max_instances"),
    db_max_connections: optionalNumber("db_max_connections"),
    supabase_instance_size: size,
  };
};

/** 2 x max_instances x db_max_connections (old and new revision overlap in a rollout) and the limit. */
const poolBudget = (tfvars: string, defaults: ReturnType<typeof stackDefaults>) => {
  const apiBlock = tfvars.match(/^api\s*=\s*\{([\s\S]*?)^\}/m)?.[1] ?? "";
  const number = (name: "max_instances" | "db_max_connections") => {
    const found = apiBlock.match(new RegExp(`^\\s*${name}\\s*=\\s*(\\d+)`, "m"))?.[1];
    return found === undefined ? defaults[name] : Number(found);
  };
  const size =
    tfvars.match(/^supabase_instance_size\s*=\s*"([^"]+)"/m)?.[1] ??
    defaults.supabase_instance_size;
  const limit = poolerClientLimit[size];
  if (limit === undefined) throw new Error(`No pooler client limit for size "${size}"`);
  return { clients: 2 * number("max_instances") * number("db_max_connections"), limit };
};

describe("instances x pool under the pooler limit (B175)", () => {
  it("Given each Terraform environment file, when its max_instances, db_max_connections and supabase_instance_size are read (stack defaults when unset), then 2 x max_instances x db_max_connections is at most the pooler client limit of that size", () => {
    const envs = join(root, "infra/terraform/envs");
    const files = readdirSync(envs).filter((file) => file.endsWith(".tfvars"));
    const defaults = stackDefaults();

    const budgets = files.map((file) => ({
      file,
      ...poolBudget(readFileSync(join(envs, file), "utf8"), defaults),
    }));

    expect(budgets.length).toBeGreaterThan(0);
    for (const budget of budgets) {
      expect(budget.clients, budget.file).toBeLessThanOrEqual(budget.limit);
    }
  });

  it("Given a Terraform environment file with a supabase_instance_size the test has no limit for, when the test runs, then it fails and names the size", () => {
    const tfvars = 'supabase_instance_size = "huge-unknown"\n\napi = {\n  max_instances = 1\n}\n';

    const run = () => poolBudget(tfvars, stackDefaults());

    expect(run).toThrow(/huge-unknown/);
  });
});

// Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits (acceptance "Config").
describe("broad rate cap config (B178)", () => {
  const capNames = ["RATE_LIMIT_USER_PER_MINUTE", "RATE_LIMIT_IP_PER_MINUTE"] as const;

  it("Given env without RATE_LIMIT_USER_PER_MINUTE and RATE_LIMIT_IP_PER_MINUTE, when config loads, then they are 300 and 1200", () => {
    const config = loadConfig(required);

    expect(config).toMatchObject({
      RATE_LIMIT_USER_PER_MINUTE: 300,
      RATE_LIMIT_IP_PER_MINUTE: 1200,
    });
  });

  it("Given either set to 0, a fraction, above 100000 or not a number, when config loads, then it fails and names the variable, never its value", () => {
    for (const name of capNames) {
      expect(loadConfig({ ...required, [name]: "7" })).toMatchObject({ [name]: 7 });
      for (const bad of ["0", "2.5", "100001", "plenty-xyz"]) {
        const run = () => loadConfig({ ...required, [name]: bad });

        expect(run).toThrow(new RegExp(name));
        expect(run).not.toThrow(new RegExp(bad.replace(".", "\\.")));
      }
    }
  });

  it("Given .env.example and Terraform, when compared with the API schema, then both names are in them", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const stackNames = [...envBlock.matchAll(/^\s+([A-Z][A-Z0-9_]*)\s+=/gm)].map((m) => m[1]);

    for (const name of capNames) {
      expect(apiConfigKeys).toContain(name);
      expect(exampleNames()).toContain(name);
      expect(stackNames).toContain(name);
    }
  });

  it("Given DATABASE_URL set, when the server starts, then the app uses the Postgres store and the startup log says rateLimits: postgres; not set, memory", () => {
    const withDb = loadConfig({
      ...required,
      DATABASE_URL: "postgresql://jovi_api:pw@127.0.0.1:6543/postgres",
    });
    const withoutDb = loadConfig(required);

    expect(configSummary(withDb)).toMatchObject({ rateLimits: "postgres" });
    expect(configSummary(withoutDb)).toMatchObject({ rateLimits: "memory" });
  });
});

// B107: the API image serves the owner web (ADR 0021). Spec: 2026-12-21-0645-host-owner-web.
describe("owner web in the API image (B107)", () => {
  it("HW16. Given the API Dockerfile, when read, then it builds @jovi/web and sets WEB_DIR=/app/web", () => {
    const dockerfile = readFileSync(join(root, "apps/api/Dockerfile"), "utf8");

    expect(dockerfile).toMatch(/pnpm --filter @jovi\/web build/);
    expect(dockerfile).toMatch(/COPY --from=build \/repo\/apps\/web\/dist \.\/web/);
    expect(dockerfile).toMatch(/WEB_DIR=\/app\/web/);
  });

  it("HW17. Given each Terraform env, when read, then the stack passes SUPABASE_PUBLISHABLE_KEY and dev sets public_api_url", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const dev = readFileSync(join(root, "infra/terraform/envs/dev.tfvars"), "utf8");

    expect(envBlock).toMatch(/^\s+SUPABASE_PUBLISHABLE_KEY\s+=/m);
    expect(dev).toMatch(/^\s*public_api_url\s*=\s*"https:\/\/[^"]+"/m);
    expect(dev).toMatch(/^supabase_publishable_key\s*=\s*"sb_publishable_[^"]+"/m);
  });
});

// B327: where help-screen feedback is emailed. Spec: agent-os/specs/2026-12-22-0500-feedback
describe("support email config (B327)", () => {
  const resend = {
    EMAIL_PROVIDER: "resend",
    EMAIL_API_KEY: "re_secretkey123",
    EMAIL_FROM: "Jovi <jobs@mail.example.com>",
    EMAIL_LINK_SECRET: "link-secret-0123456789abcdef-0123456789",
    PUBLIC_API_URL: "https://api.example.com",
  };

  it("Given SUPPORT_EMAIL is support@jovi.test, when the config loads, then it is read", () => {
    const config = loadConfig({ ...required, SUPPORT_EMAIL: "support@jovi.test" });

    expect((config as Record<string, unknown>).SUPPORT_EMAIL).toBe("support@jovi.test");
  });

  it("Given SUPPORT_EMAIL is not-an-email or Jovi <support@jovi.test>, when the config loads, then startup fails naming SUPPORT_EMAIL and not its value", () => {
    for (const bad of ["not-an-email", "Jovi <support@jovi.test>"]) {
      const run = () => loadConfig({ ...required, SUPPORT_EMAIL: bad });

      expect(run).toThrow(/SUPPORT_EMAIL/);
      expect(run).not.toThrow(bad === "not-an-email" ? /not-an-email/ : /support@jovi\.test/);
    }
  });

  it("Given EMAIL_PROVIDER=resend with every other email value set and no SUPPORT_EMAIL, when the config loads, then startup fails naming SUPPORT_EMAIL", () => {
    const run = () => loadConfig({ ...required, ...resend });

    expect(run).toThrow(/SUPPORT_EMAIL/);
  });

  it("Given .env.example and the config schema, when the drift test runs, then both list SUPPORT_EMAIL, and the Terraform stack env names SUPPORT_EMAIL", () => {
    const stack = readFileSync(join(root, "infra/terraform/stack/main.tf"), "utf8");
    const envBlock = stack.match(/\n {2}env = \{\n([\s\S]*?)\n {2}\}/)?.[1] ?? "";
    const variables = readFileSync(join(root, "infra/terraform/stack/variables.tf"), "utf8");

    expect(apiConfigKeys).toContain("SUPPORT_EMAIL");
    expect(exampleNames()).toContain("SUPPORT_EMAIL");
    expect(envBlock).toMatch(/^\s+SUPPORT_EMAIL\s+=/m);
    expect(variables).toMatch(/support_email\s*=\s*optional\(string/);
  });

  it("Given a config, when the startup summary is logged, then it says whether a support email is set, never the address", () => {
    const set = configSummary(loadConfig({ ...required, SUPPORT_EMAIL: "support@jovi.test" }));
    const unset = configSummary(loadConfig(required));

    expect(set).toMatchObject({ supportEmail: true });
    expect(unset).toMatchObject({ supportEmail: false });
    expect(JSON.stringify(set)).not.toContain("support@jovi.test");
  });
});

// Spec: agent-os/specs/2026-12-22-1500-real-push (B73)
describe("push config (B73)", () => {
  it("Given PUSH_PROVIDER=expo and no EXPO_ACCESS_TOKEN, when the config loads, then it fails naming EXPO_ACCESS_TOKEN and not its value", () => {
    const expo = { ...required, PUSH_PROVIDER: "expo" };

    const missing = () => loadConfig(expo);
    const short = () => loadConfig({ ...expo, EXPO_ACCESS_TOKEN: "tooshort-value" });

    expect(missing).toThrow(/EXPO_ACCESS_TOKEN/);
    expect(short).toThrow(/EXPO_ACCESS_TOKEN/);
    expect(short).not.toThrow(/tooshort-value/);
  });
});
