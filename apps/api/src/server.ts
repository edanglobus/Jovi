import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { loadConfig } from "./platform/config";
import { createLogger } from "./platform/logger";

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const app = createApp();

serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  logger.info("api started", { port: info.port, env: config.NODE_ENV });
});
