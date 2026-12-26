// Module: connections. A business's, or one person's, own accounts at other apps: connecting, keeping
// the secrets sealed and renewed, disconnecting. Knows no app by name and no job. Publishes
// ConnectionReady and ConnectionBroken (outbox).
// This file is the only public door into the module. Other modules import from here only.
import { randomBytes } from "node:crypto";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { RateLimits } from "../../platform/rate-limit";
import { createSecretBox } from "./adapters/crypto/secret-box";
import { createCallerConnections, createWorkingConnections } from "./adapters/db/connections.repo";
import { mountConnectionRoutes } from "./adapters/http/connections.routes";
import { connectUseCases } from "./application/connect";
import { manageUseCases } from "./application/manage";
import { type UsableAccount, type UseAnswer, useConnection } from "./application/use-connection";
import {
  type AppEntry,
  appsById,
  type GrantedAccess,
  type GrantedAccount,
} from "./domain/app-entry";

export type { AppEntry, GrantedAccess, GrantedAccount, UsableAccount, UseAnswer };
export { mountConnectionRoutes };

const realSleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export function createConnectionsModule(deps: {
  db: Db;
  rateLimits: RateLimits;
  /** Each entry's connector wrapped by outsideTransaction. */
  apps: readonly AppEntry[];
  /** CONNECTIONS_KEY. Not set: nothing can be sealed, so no app is offered. */
  sealingKeys: string | undefined;
  /** INTEGRATIONS_OFF. */
  off: readonly string[];
  publicApiUrl: string;
  logger: Logger;
  errorReporter: ErrorReporter;
  sleep?: ((ms: number) => Promise<void>) | undefined;
}) {
  const { logger, rateLimits, sealingKeys } = deps;
  const known = appsById(deps.apps);
  const apps = new Map([...known].filter(([id]) => sealingKeys && !deps.off.includes(id)));
  // With no key there is no app, so the random one never seals anything that is kept.
  const box = createSecretBox(sealingKeys ?? `none:${randomBytes(32).toString("hex")}`);
  const connections = createCallerConnections(deps.db);
  return {
    connect: connectUseCases({
      apps,
      connections,
      box,
      rateLimits,
      logger,
      errorReporter: deps.errorReporter,
      returnUrl: `${deps.publicApiUrl}/integrations/return`,
    }),
    manage: manageUseCases({ apps, known, connections, box, logger }),
    /** For other modules' queue handlers: see useConnection. */
    use: useConnection({
      apps,
      connections: createWorkingConnections(deps.db),
      box,
      logger,
      sleep: deps.sleep ?? realSleep,
    }),
  };
}
