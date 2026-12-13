import { z } from "zod";

// All env vars are read and checked here, once, at startup. Nowhere else reads process.env.
// .env.example leaves optional values empty ("KEY="). Empty means not set.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(8080),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "fatal"]).default("info"),
  GCP_PROJECT_ID: optional(z.string()),
  SENTRY_DSN: optional(z.url()),
  SMS_PROVIDER: z.enum(["fake", "twilio"]).default("fake"),
  // Not set: every /v1 request is refused (deny by default). The trailing slash is dropped so
  // the token issuer matches exactly.
  // /docs and /openapi.json. Not set: on outside production, off in production.
  API_DOCS: optional(z.enum(["on", "off"])),
  SUPABASE_URL: optional(z.url().transform((url) => url.replace(/\/+$/, ""))),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return configSchema.parse(env);
}

/** Serve the API docs? Explicit API_DOCS wins; otherwise only outside production. */
export const docsEnabled = (config: Config) =>
  config.API_DOCS ? config.API_DOCS === "on" : config.NODE_ENV !== "production";
