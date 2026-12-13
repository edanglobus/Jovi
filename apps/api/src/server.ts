import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { docsEnabled, loadConfig } from "./platform/config";
import { createSupabaseTokenVerifier, rejectAllTokens } from "./platform/http";
import { createLogger } from "./platform/logger";
import { createNoopErrorReporter } from "./platform/monitoring";

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL, { service: "api", env: config.NODE_ENV });
const errorReporter = createNoopErrorReporter(); // Sentry adapter replaces this (see ADR 0005)

// Last line of defense: log, report, and exit so Cloud Run starts a clean instance.
const crash = (kind: string) => (error: unknown) => {
  logger.fatal(kind, { error });
  errorReporter.capture(error, { kind });
  process.exit(1);
};
process.on("uncaughtException", crash("uncaught exception"));
process.on("unhandledRejection", crash("unhandled rejection"));

if (!config.SUPABASE_URL) logger.warn("SUPABASE_URL is not set: every /v1 request is refused");
const verifyToken = config.SUPABASE_URL
  ? createSupabaseTokenVerifier(config.SUPABASE_URL)
  : rejectAllTokens;

const app = createApp({
  logger,
  errorReporter,
  gcpProjectId: config.GCP_PROJECT_ID,
  verifyToken,
  docs: docsEnabled(config),
});
const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  logger.info("api started", { port: info.port });
});

// Cloud Run sends SIGTERM before stopping an instance. Finish open requests first.
process.on("SIGTERM", () => {
  logger.info("api stopping");
  server.close(() => process.exit(0));
});
