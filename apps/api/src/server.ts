import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createSessionMinter } from "./integrations/auth-session";
import { createEmailSender } from "./integrations/email";
import { createLeakedPasswords } from "./integrations/leaked-passwords";
import { createMapsProvider } from "./integrations/maps";
import { createPdfWriter } from "./integrations/pdf";
import { createPushReceipts, createPushSender } from "./integrations/push";
import { createSmsProvider } from "./integrations/sms";
import { createSpreadsheetWriter } from "./integrations/spreadsheet";
import {
  createFileStorage,
  createLogoReader,
  createStorageRemover,
  createStorageWriter,
} from "./integrations/storage";
import { createPushDevices } from "./modules/messaging";
import {
  configSummary,
  docsEnabled,
  emailLinks,
  loadConfig,
  warnPooler,
  webPublicConfig,
} from "./platform/config";
import { createPostgresDb, unavailableDb } from "./platform/db";
import { createSupabaseTokenVerifier, createWebHost, rejectAllTokens } from "./platform/http";
import { createLogger } from "./platform/logger";
import { createNoopErrorReporter, safeReporter } from "./platform/monitoring";
import { createPostgresRateLimits } from "./platform/rate-limit";

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL, { service: "api", env: config.APP_ENV });
logger.info("config loaded", configSummary(config));
warnPooler(config, logger);
// The Sentry adapter replaces the noop, inside safeReporter (see ADR 0005).
const errorReporter = safeReporter(createNoopErrorReporter());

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
const db = config.DATABASE_URL
  ? createPostgresDb(config.DATABASE_URL, config.DB_MAX_CONNECTIONS)
  : unavailableDb;

// Expo reads and forgets phones through messaging (B73); the fake needs none.
const push = createPushSender(config, { devices: createPushDevices(db), logger });
const sessionMinter = createSessionMinter(config, { db, logger, errorReporter });
if (!config.SUPABASE_SECRET_KEY?.startsWith("sb_secret_")) {
  logger.warn("SUPABASE_SECRET_KEY is not an sb_secret_ key: code login and sign up answer 503");
}
const app = createApp({
  logger,
  errorReporter,
  gcpProjectId: config.GCP_PROJECT_ID,
  verifyToken,
  docs: docsEnabled(config),
  db,
  push,
  pushReceipts: createPushReceipts(config),
  email: createEmailSender(config),
  sms: createSmsProvider(config),
  spreadsheet: createSpreadsheetWriter(),
  // Reads its fonts now: a missing one fails the start.
  pdf: createPdfWriter(),
  maps: createMapsProvider(config),
  storage: createFileStorage(config),
  storageRemover: createStorageRemover(config),
  logoReader: createLogoReader(config),
  storageWriter: createStorageWriter(config),
  sessionMinter,
  leakedPasswords: createLeakedPasswords(config),
  trustedProxyCount: config.TRUSTED_PROXY_COUNT,
  limitsHmacSecret: config.LIMITS_HMAC_SECRET,
  reservedNamesHmacSecret: config.RESERVED_NAMES_HMAC_SECRET,
  emailLinks: emailLinks(config),
  // The first real app comes with its own spec: until then the list is empty.
  connectedApps: [],
  connectionsKey: config.CONNECTIONS_KEY,
  integrationsOff: config.INTEGRATIONS_OFF?.split(",") ?? [],
  supportEmail: config.SUPPORT_EMAIL,
  // Shared by every instance whenever there is a database (B178); else the memory store.
  ...(config.DATABASE_URL
    ? { rateLimits: createPostgresRateLimits({ db, hmacSecret: config.LIMITS_HMAC_SECRET }) }
    : {}),
  rateLimitUserPerMinute: config.RATE_LIMIT_USER_PER_MINUTE,
  rateLimitIpPerMinute: config.RATE_LIMIT_IP_PER_MINUTE,
  ...(config.WEB_DIR
    ? { web: createWebHost({ dir: config.WEB_DIR, publicConfig: webPublicConfig(config) }) }
    : {}),
});
// The event outbox timer (B76, every 10 s). Offer alerts and job reminders run in pg_cron and
// reach the API as outbox events (B93). The work queue timer (B172, every 10 s) runs slow work
// after the request. Without a database there is nothing to deliver or run.
const stopTimers = (() => {
  if (!config.DATABASE_URL) return () => undefined;
  const stops = [app.outbox.start(), app.queue.start()];
  return () => {
    for (const stop of stops) stop();
  };
})();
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
