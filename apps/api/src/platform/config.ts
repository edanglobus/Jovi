import { z } from "zod";

// All env vars are read and checked here, once, at startup. Nowhere else reads process.env.
const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(8080),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "fatal"]).default("info"),
  GCP_PROJECT_ID: z.string().optional(),
  SENTRY_DSN: z.string().url().optional(),
  SMS_PROVIDER: z.enum(["fake", "twilio"]).default("fake"),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return configSchema.parse(env);
}
