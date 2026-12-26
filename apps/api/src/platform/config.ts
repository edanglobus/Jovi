import { randomBytes } from "node:crypto";
import { appEnvSchema, baseUrlSchema, optionalEnv, parseEnv, storeUrlSchema } from "@jovi/shared";
import { z } from "zod";
import type { Logger } from "./logger";

// All env vars are read and checked here, once, at startup. Nowhere else reads process.env.
// Rules: agent-os/standards/global/config.md. Every name here is in .env.example (a test checks).
const address = String.raw`[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+`;
// a@b.c or Name <a@b.c>. No CR or LF in the name: it goes into the From header.
const emailFromPattern = new RegExp(`^(${address}|[^<>\\r\\n]+ <${address}>)$`);

const configFields = z.object({
  // Which environment this is (local, dev, staging, prod). NODE_ENV is only the Node build mode.
  APP_ENV: appEnvSchema,
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(8080),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "fatal"]).default("info"),
  GCP_PROJECT_ID: optionalEnv(z.string()),
  SENTRY_DSN: optionalEnv(z.url()),
  SMS_PROVIDER: z.enum(["fake", "twilio"]).default("fake"),
  // Leaked-password check for new passwords (B132): the Pwned Passwords range API (no key, only
  // 5 SHA-1 characters leave). Every cloud env sets pwnedpasswords (Terraform); the fake knows a few.
  LEAKED_PASSWORDS_PROVIDER: z.enum(["fake", "pwnedpasswords"]).default("fake"),
  PUSH_PROVIDER: z.enum(["fake", "expo"]).default("fake"),
  // Expo push access token (B73), secret store; Expo "enhanced push security" is on, so pushes
  // need it. Required with expo. B326 adds the value.
  EXPO_ACCESS_TOKEN: optionalEnv(z.string().min(20, "At least 20 characters")),
  // Customer email (ADR 0020). "fake" everywhere until B129 has a Resend key and domain.
  EMAIL_PROVIDER: z.enum(["fake", "resend"]).default("fake"),
  // Secret store. The prefix check makes a pasted wrong key fail at startup, not at first send.
  EMAIL_API_KEY: optionalEnv(z.string().startsWith("re_", "Must start with re_")),
  EMAIL_FROM: optionalEnv(z.string().regex(emailFromPattern, "Must be a@b.c or Name <a@b.c>")),
  // Keys the email unsubscribe links (B125). Secret store. Not set: a random key per process.
  EMAIL_LINK_SECRET: optionalEnv(z.string().min(32, "At least 32 characters")),
  // Public https base of the API, for links in emails (B125). Fake and not set: api.jovi.invalid.
  PUBLIC_API_URL: optionalEnv(
    baseUrlSchema.refine((url) => url.startsWith("https://"), "Must be an https url"),
  ),
  // Where help-screen feedback is emailed (B327). One plain address: it is a To address.
  SUPPORT_EMAIL: optionalEnv(z.email("Must be a@b.c")),
  // /docs and /openapi.json. Off unless "on" (local dev sets it in .env).
  API_DOCS: optionalEnv(z.enum(["on", "off"])),
  // Not set: every /v1 request is refused (deny by default). The trailing slash is dropped so
  // the token issuer matches exactly.
  SUPABASE_URL: optionalEnv(baseUrlSchema),
  // The API's limited role jovi_api (ADR 0014). Not set: calls that need the database answer 503.
  DATABASE_URL: optionalEnv(z.string().regex(/^postgres(ql)?:\/\//, "Must be a postgres:// url")),
  // Connections each instance keeps open (B175). Instances x this x 2 (rollout overlap) must fit
  // the pooler's client limit; a vitest checks every Terraform env.
  DB_MAX_CONNECTIONS: z.coerce.number().int().min(1).max(50).default(5),
  // Proxies in front that append to X-Forwarded-For: Cloud Run alone 1, behind a load balancer
  // 2, local dev 0 (socket address). Required: a wrong guess breaks every limit by address.
  TRUSTED_PROXY_COUNT: z.coerce.number().int().min(0).max(5),
  // Broad caps on every /v1 and /auth call per minute (B178): per signed-in user and per client
  // address. Defaults and why: agent-os/specs/2026-12-15-1948-shared-rate-limits/shape.md.
  RATE_LIMIT_USER_PER_MINUTE: z.coerce.number().int().min(1).max(100_000).default(300),
  RATE_LIMIT_IP_PER_MINUTE: z.coerce.number().int().min(1).max(100_000).default(1200),
  // Keys the HMAC of phones, addresses and codes kept for limits (B42). Secret store.
  LIMITS_HMAC_SECRET: z.string().min(32, "At least 32 characters"),
  // Keys the HMAC of every username ever saved (B37), so an old or removed person's name is
  // never given again. Secret store. Never rotate it: old names would become free.
  RESERVED_NAMES_HMAC_SECRET: z.string().min(32, "At least 32 characters"),
  // Supabase Auth admin key (sb_secret_...), mints the session after an SMS code (ADR 0015).
  // Not set, or not an sb_secret_ key: code login answers 503 (integrations/auth-session).
  SUPABASE_SECRET_KEY: optionalEnv(z.string()),
  // Server only: never in a phone or web build. The key allows Places API (New) only (B82).
  // Required in staging and prod (below); not set elsewhere: the fake answers fixed addresses.
  GOOGLE_MAPS_API_KEY: optionalEnv(z.string().min(1)),
  // Signed file links (B170). Supabase in the cloud, the fake locally.
  STORAGE_PROVIDER: z.enum(["fake", "supabase"]).default("fake"),
  // Sent as `apikey` with the caller's own token, so Storage RLS decides. Public, but never
  // the sb_secret_ key: that would skip RLS.
  SUPABASE_PUBLISHABLE_KEY: optionalEnv(
    z.string().startsWith("sb_publishable_", "Must start with sb_publishable_"),
  ),
  // Seals the keys of connected accounts (Google Calendar, Quo). Secret store. "id:secret", more with
  // commas: the first seals, the others still open old ones, so it can be changed with no reconnecting.
  // Not set: no app can be connected.
  CONNECTIONS_KEY: optionalEnv(
    z
      .string()
      .regex(
        /^[a-z0-9]{1,16}:[A-Za-z0-9+/=_-]{32,}(,[a-z0-9]{1,16}:[A-Za-z0-9+/=_-]{32,})*$/,
        "Must be id:secret, the secret at least 32 characters",
      )
      .refine((keys) => {
        const ids = keys.split(",").map((entry) => entry.split(":")[0]);
        return new Set(ids).size === ids.length;
      }, "Two keys have the same id"),
  ),
  // Ids of connected apps to stop for now, with commas. Their waiting work waits; nothing is lost.
  INTEGRATIONS_OFF: optionalEnv(
    z.string().regex(/^[a-z][a-z0-9_]*(,[a-z][a-z0-9_]*)*$/, "Must be app ids with commas"),
  ),
  // Folder of the owner web build (B107, ADR 0021). The image sets /app/web; not set (local dev,
  // tests): the API serves no web pages.
  WEB_DIR: optionalEnv(z.string().min(1)),
  // "Stay logged in for 30 days" on the hosted web (B118). Off until the GoTrue hand check
  // (spec 2026-12-15-0555-web-session-hardening) passed on that environment's project.
  WEB_STAY_LOGGED_IN: optionalEnv(z.enum(["on", "off"])).transform((value) => value ?? "off"),
  // The app's page in each store, for the join page (B478). Not set: no button for it.
  APP_STORE_URL: optionalEnv(storeUrlSchema),
  PLAY_STORE_URL: optionalEnv(storeUrlSchema),
});

// Checks across fields. Kept apart so apiConfigKeys can still read the object's shape.
const cloudChecked = configFields.superRefine((config, ctx) => {
  if (config.APP_ENV !== "staging" && config.APP_ENV !== "prod") return;
  // Real customers type addresses there: the fake's few fixed addresses would be wrong (B82).
  if (!config.GOOGLE_MAPS_API_KEY)
    ctx.addIssue({
      code: "custom",
      path: ["GOOGLE_MAPS_API_KEY"],
      message: "Required in staging and prod",
    });
  // A fake answers "sent" and sends nothing, or lets a leaked password in. SMS may stay fake: it is
  // V1 (ADR 0020). Storage answers 503 there by itself (integrations/storage).
  for (const key of ["EMAIL_PROVIDER", "PUSH_PROVIDER", "LEAKED_PASSWORDS_PROVIDER"] as const) {
    if (config[key] === "fake")
      ctx.addIssue({ code: "custom", path: [key], message: "Not fake in staging and prod" });
  }
});
const configSchema = cloudChecked.superRefine((config, ctx) => {
  if (config.STORAGE_PROVIDER === "supabase") {
    for (const key of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"] as const) {
      if (!config[key])
        ctx.addIssue({ code: "custom", path: [key], message: "Required with supabase" });
    }
  }
  if (config.PUSH_PROVIDER === "expo" && !config.EXPO_ACCESS_TOKEN)
    ctx.addIssue({ code: "custom", path: ["EXPO_ACCESS_TOKEN"], message: "Required with expo" });
  if (config.EMAIL_PROVIDER !== "resend") return;
  for (const key of [
    "EMAIL_API_KEY",
    "EMAIL_FROM",
    "EMAIL_LINK_SECRET",
    "PUBLIC_API_URL",
    "SUPPORT_EMAIL",
  ] as const) {
    if (!config[key])
      ctx.addIssue({ code: "custom", path: [key], message: "Required with resend" });
  }
});

export type Config = z.infer<typeof configSchema>;
export const apiConfigKeys = Object.keys(configFields.shape) as (keyof Config)[];

/** Fails fast with the names of the bad variables, never their values (they may be secrets). */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return parseEnv(configSchema, env, "API");
}

/** Serve the API docs? Only when asked for (deny by default): .env.example turns them on locally. */
export const docsEnabled = (config: Config) => config.API_DOCS === "on";

// Only for the fake: it sends nothing, so these links never reach a person. .invalid is a
// reserved name, and https keeps the email port's checkMessage happy.
const FAKE_PUBLIC_API_URL = "https://api.jovi.invalid";

/**
 * Key and base URL of the links in customer emails (unsubscribe). Resend requires both. No key
 * set: a random one per process, never a fixed string in code (it would be a known live key on
 * any deployed env still on the fake). Call once at startup.
 */
export const emailLinks = (
  config: Partial<Pick<Config, "EMAIL_LINK_SECRET" | "PUBLIC_API_URL">>,
) => ({
  secret: config.EMAIL_LINK_SECRET ?? randomBytes(32).toString("hex"),
  publicApiUrl: config.PUBLIC_API_URL ?? FAKE_PUBLIC_API_URL,
});

/** The web address people can open, or null when only the fake's placeholder is there (B478). */
export const realAddress = (links: { publicApiUrl: string }): string | null =>
  links.publicApiUrl === FAKE_PUBLIC_API_URL ? null : links.publicApiUrl;

/**
 * The owner web's public settings, served as /config.json (B107, ADR 0021). Same names as the
 * app's EXPO_PUBLIC_* values; only public values, and a value not set is left out. This origin
 * serves /auth/web-session; WEB_STAY_LOGGED_IN turns the box on once the hand check passed.
 */
export function webPublicConfig(config: Config): Record<string, string> {
  const values: Record<string, string | undefined> = {
    EXPO_PUBLIC_APP_ENV: config.APP_ENV,
    EXPO_PUBLIC_API_URL: config.PUBLIC_API_URL,
    EXPO_PUBLIC_SUPABASE_URL: config.SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.SUPABASE_PUBLISHABLE_KEY,
    EXPO_PUBLIC_WEB_STAY_LOGGED_IN: config.WEB_STAY_LOGGED_IN,
    EXPO_PUBLIC_APP_STORE_URL: config.APP_STORE_URL,
    EXPO_PUBLIC_PLAY_STORE_URL: config.PLAY_STORE_URL,
    // Help shows the address that feedback goes to (B328).
    EXPO_PUBLIC_SUPPORT_EMAIL: config.SUPPORT_EMAIL,
  };
  return Object.fromEntries(
    Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
}

/** What to log at startup: the environment and which features are on, never a value. */
export const configSummary = (config: Config) => ({
  appEnv: config.APP_ENV,
  auth: Boolean(config.SUPABASE_URL),
  database: Boolean(config.DATABASE_URL),
  docs: docsEnabled(config),
  sms: config.SMS_PROVIDER,
  leakedPasswords: config.LEAKED_PASSWORDS_PROVIDER,
  push: config.PUSH_PROVIDER,
  email: config.EMAIL_PROVIDER,
  emailLinkSecret: Boolean(config.EMAIL_LINK_SECRET),
  publicApiUrl: Boolean(config.PUBLIC_API_URL),
  supportEmail: Boolean(config.SUPPORT_EMAIL),
  maps: Boolean(config.GOOGLE_MAPS_API_KEY),
  connectionsKey: Boolean(config.CONNECTIONS_KEY),
  integrationsOff: config.INTEGRATIONS_OFF ?? "",
  web: Boolean(config.WEB_DIR),
  pooler: poolerMode(config.DATABASE_URL),
  poolSize: config.DB_MAX_CONNECTIONS,
  // server.ts uses the shared Postgres store whenever there is a database.
  rateLimits: config.DATABASE_URL ? ("postgres" as const) : ("memory" as const),
});

/**
 * How DATABASE_URL reaches Postgres (B175): Supavisor on a pooler.supabase.com host, transaction
 * mode on 6543 and session mode on 5432; anything else direct. Only the mode is ever logged.
 */
export function poolerMode(url: string | undefined): "transaction" | "session" | "direct" | "none" {
  if (!url) return "none";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "direct";
  }
  if (!parsed.hostname.endsWith(".pooler.supabase.com")) return "direct";
  if (parsed.port === "6543") return "transaction";
  if ((parsed.port || "5432") === "5432") return "session";
  return "direct";
}

/** Cloud envs should use the transaction pooler: many instances x pool can't run it out. Warns, never stops. */
export function warnPooler(config: Config, logger: Logger): void {
  if (config.APP_ENV === "local") return;
  const pooler = poolerMode(config.DATABASE_URL);
  if (pooler === "transaction" || pooler === "none") return;
  logger.warn(
    "DATABASE_URL is not the transaction pooler (port 6543): instances may run out of connections",
    {
      pooler,
    },
  );
}
