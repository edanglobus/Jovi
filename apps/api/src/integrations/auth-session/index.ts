// Public API of the session integration (ADR 0015). Pick the adapter from config, nowhere else.
import type { Config } from "../../platform/config";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import { createSupabaseSessionMinter } from "./supabase";
import { unavailableSessionMinter } from "./unavailable";

export type { FakeAuthUser } from "./fake";
export { createFakeSessionMinter } from "./fake";
export type { MintedSession, RefreshedSession, SessionMinter } from "./port";
export { createSupabaseSessionMinter };

/**
 * The Supabase adapter when both the url and an sb_secret_ key are set; else the unavailable
 * minter, so code login answers 503 (deny by default). A legacy service_role JWT is refused too.
 */
export function createSessionMinter(
  config: Pick<Config, "SUPABASE_URL" | "SUPABASE_SECRET_KEY">,
  deps: { db: Db; logger: Logger; errorReporter: ErrorReporter; fetch?: typeof globalThis.fetch },
) {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: secretKey } = config;
  if (!url || !secretKey?.startsWith("sb_secret_")) return unavailableSessionMinter;
  return createSupabaseSessionMinter({
    url,
    secretKey,
    fetch: deps.fetch ?? globalThis.fetch,
    db: deps.db,
    logger: deps.logger,
    errorReporter: deps.errorReporter,
  });
}
