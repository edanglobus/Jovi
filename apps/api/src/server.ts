import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createSessionMinter } from "./integrations/auth-session";
import { createMapsProvider } from "./integrations/maps";
import { createPushSender } from "./integrations/push";
import { createSmsProvider } from "./integrations/sms";
import { createSpreadsheetWriter } from "./integrations/spreadsheet";
import { createMessagingModule } from "./modules/messaging";
import { configSummary, docsEnabled, loadConfig } from "./platform/config";
import { createPostgresDb, unavailableDb } from "./platform/db";
import { createSupabaseTokenVerifier, rejectAllTokens } from "./platform/http";
import { createLogger } from "./platform/logger";
import { createNoopErrorReporter } from "./platform/monitoring";

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL, { service: "api", env: config.APP_ENV });
logger.info("config loaded", configSummary(config));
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

if (!config.DATABASE_URL) logger.warn("DATABASE_URL is not set: database calls answer 503");
const db = config.DATABASE_URL ? createPostgresDb(config.DATABASE_URL) : unavailableDb;

const push = createPushSender(config);
const sessionMinter = createSessionMinter(config, { db, logger, errorReporter });
if (!config.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")) {
  logger.warn("SUPABASE_SECRET_KEY is not an sb_secret_ key: SMS code login answers 503");
}
const app = createApp({
  logger,
  errorReporter,
  gcpProjectId: config.GCP_PROJECT_ID,
  verifyToken,
  docs: docsEnabled(config),
  db,
  push,
  sms: createSmsProvider(config),
  spreadsheet: createSpreadsheetWriter(),
  maps: createMapsProvider(config),
  sessionMinter,
  trustedProxyCount: config.TRUSTED_PROXY_COUNT,
  limitsHmacSecret: config.LIMITS_HMAC_SECRET,
});
// Timers: offer alerts (B22), job reminders (B23) and the event outbox (B76, every 10 s).
// Without a database there is nothing to sweep.
const stopSweeps = config.DATABASE_URL
  ? createMessagingModule({ db, push, logger, errorReporter }).startTimers()
  : () => undefined;
const stopOutbox = config.DATABASE_URL ? app.outbox.start() : () => undefined;
const stopTimers = () => {
  stopSweeps();
  stopOutbox();
};
const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  logger.info("api started", { port: info.port });
});

// Cloud Run sends SIGTERM before stopping an instance. Finish open requests first.
process.on("SIGTERM", () => {
  logger.info("api stopping");
  stopTimers();
  server.close(() => {
    void db.close().finally(() => process.exit(0));
  });
});
