// Config helpers for both apps (standards/global/config.md): which environment this is, the
// app's own env schema, and a fail-fast error that names variables but never shows a value.
import { z } from "zod";

/** Where a build runs. Code branches on config values, never on this name. */
export const appEnvs = ["local", "dev", "staging", "prod"] as const;
export type AppEnv = (typeof appEnvs)[number];

/** .env.example leaves optional values empty ("KEY="). Empty means not set. */
export const optionalEnv = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

export const appEnvSchema = optionalEnv(z.enum(appEnvs)).transform((env): AppEnv => env ?? "local");

/** A url without its trailing slash, so paths join the same way everywhere. */
export const baseUrlSchema = z.url().transform((url) => url.replace(/\/+$/, ""));

/** The app's page in a store. */
export const storeUrlSchema = z.url({ protocol: /^https$/ });

/** A Sentry project's address for sending errors: https, with its public key as the user name. */
export const sentryDsnSchema = z.url({ protocol: /^https$/ }).refine((dsn) => {
  const { username, password } = new URL(dsn);
  return username !== "" && password === "";
}, "Must be https://<public key>@<host>/<project>");

/** Parses env with a schema; on failure throws one message with each bad name, never a value. */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  env: Record<string, unknown>,
  app: string,
) {
  const parsed = schema.safeParse(env);
  if (parsed.success) return parsed.data as z.output<T>;
  const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))].sort();
  throw new Error(`${app} config is not valid. Check these env vars: ${names.join(", ")}`);
}

/** A new secret key (sb_secret_) or a legacy service_role JWT. */
function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json)?.role === "service_role";
  } catch {
    return false;
  }
}

// The app ships these inside its bundle, so none of them may be a secret (only EXPO_PUBLIC_*).
const appConfigSchema = z
  .object({
    EXPO_PUBLIC_APP_ENV: appEnvSchema,
    // Not set: the app can't reach the API and says so (deny by default).
    EXPO_PUBLIC_API_URL: optionalEnv(baseUrlSchema),
    EXPO_PUBLIC_SUPABASE_URL: optionalEnv(baseUrlSchema),
    // Supabase's publishable key: public by design (RLS protects data), still per environment.
    // A secret key here would ship inside the app, so one fails fast.
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optionalEnv(
      z.string().refine((key) => !isSecretKey(key), "Must not be a secret key"),
    ),
    // `passwordLogin`: shows "Log in" on Welcome; the API decides. Off by default here (the web);
    // the phone app reads not set as on (apps/mobile/src/config.ts, B44).
    EXPO_PUBLIC_EMAIL_LOGIN: optionalEnv(z.enum(["on", "off"])),
    // `webStayLoggedIn`: "on" means this web origin forwards /auth/web-session to the API (B118).
    EXPO_PUBLIC_WEB_STAY_LOGGED_IN: optionalEnv(z.enum(["on", "off"])),
    // Help shows it with "Email us" (B328). Not set: neither shows.
    EXPO_PUBLIC_SUPPORT_EMAIL: optionalEnv(z.email()),
    // The join page's store buttons (B478). Not set: no button.
    EXPO_PUBLIC_APP_STORE_URL: optionalEnv(storeUrlSchema),
    EXPO_PUBLIC_PLAY_STORE_URL: optionalEnv(storeUrlSchema),
    // Where errors are sent (Sentry, B860). Public by design: it can only send. Not set: none are.
    EXPO_PUBLIC_SENTRY_DSN: optionalEnv(sentryDsnSchema),
  })
  // Sign-in codes and tokens go to these urls: only a local build may use plain http.
  .superRefine((config, ctx) => {
    if (config.EXPO_PUBLIC_APP_ENV === "local") return;
    for (const key of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_SUPABASE_URL"] as const) {
      const url = config[key];
      if (url && !url.startsWith("https://")) {
        ctx.addIssue({ code: "custom", path: [key], message: "Must be https outside local" });
      }
    }
  });

export type AppConfig = z.infer<typeof appConfigSchema>;
export const appConfigKeys = Object.keys(appConfigSchema.shape) as (keyof AppConfig)[];

export const parseAppConfig = (env: Record<string, string | undefined>): AppConfig =>
  parseEnv(appConfigSchema, env, "App");

/** Welcome shows the email or username way in. Only hides a button: the API decides (B44). */
export const passwordLogin = (config: AppConfig): boolean =>
  config.EXPO_PUBLIC_EMAIL_LOGIN === "on";

/** The web log in page offers "Stay logged in for 30 days". Off unless the origin forwards it. */
export const webStayLoggedIn = (config: AppConfig): boolean =>
  config.EXPO_PUBLIC_WEB_STAY_LOGGED_IN === "on";
