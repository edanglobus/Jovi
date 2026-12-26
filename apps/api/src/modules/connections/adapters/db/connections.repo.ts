// Postgres side of the connections ports: the connections.* functions of migration 20261229090000.
import { connectionSchema } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { AppScope, CallerConnections, WorkingConnections } from "../../application/ports";

// `provider` in the database is `app` in the API: the word people know.
const connectionRow = z
  .object({
    id: z.uuid(),
    provider: z.string(),
    status: connectionSchema.shape.status,
    accountLabel: z.string().nullable(),
    settings: connectionSchema.shape.settings,
    connectedAt: utcTime,
    lastOkAt: utcTime.nullable(),
  })
  .transform(({ provider, ...rest }) => ({ ...rest, app: provider }));

const listAnswer = z
  .object({ manages: z.boolean(), connections: z.array(connectionRow) })
  .nullable();

const refusal = z.object({ outcome: z.enum(["not_found", "feature_off"]) });
const startAnswer = z.enum(["started", "not_found", "feature_off"]);
const takeAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("taken"), sealedVerifier: z.string() }),
  refusal.extend({ outcome: z.enum(["not_found", "feature_off", "connect_expired"]) }),
]);
const saveAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("saved"), connection: connectionRow }),
  refusal.extend({ outcome: z.enum(["not_found", "feature_off", "already_connected"]) }),
]);

const ownerRow = z.object({
  businessId: z.uuid(),
  userId: z.uuid().nullable(),
  provider: z.string(),
  vendorAccountId: z.string(),
});
const disconnectAnswer = z
  .object({ owner: ownerRow, sealedSecret: z.string().nullable() })
  .nullable();
const openAnswer = z
  .object({
    id: z.uuid(),
    status: z.enum(["active", "broken", "disconnected"]),
    owner: ownerRow,
    settings: z.record(z.string(), z.string()),
    sealedSecret: z.string().nullable(),
    secretVersion: z.number(),
    expiresAt: utcTime.nullable(),
  })
  .nullable();

const scopeParams = (scope: AppScope) => [
  scope.businessId,
  scope.provider,
  scope.personal,
  scope.feature,
];

export function createCallerConnections(db: Db): CallerConnections {
  /** One function call as the caller, answered in the column `answer`. */
  const ask = (userId: string, text: string, params: readonly unknown[]) =>
    db.asCaller(userId, async (query) => {
      const [row] = await query<{ answer: unknown }>(text, params);
      return row?.answer ?? null;
    });

  return {
    list: async (userId, businessId) =>
      listAnswer.parse(await ask(userId, "select connections.list($1) as answer", [businessId])),
    refusal: async (userId, scope) =>
      refusal.shape.outcome
        .nullable()
        .parse(
          await ask(userId, "select connections.refusal($1, $2, $3) as answer", [
            scope.businessId,
            scope.personal,
            scope.feature,
          ]),
        ),
    startSignIn: async (userId, scope, { stateHash, sealedVerifier }) =>
      startAnswer.parse(
        await ask(
          userId,
          "select connections.start_sign_in($1, $2, $3, $4, $5::text::bytea, $6) as answer",
          [...scopeParams(scope), `\\x${stateHash.toString("hex")}`, sealedVerifier],
        ),
      ),
    takeSignIn: async (userId, scope, stateHash) =>
      takeAnswer.parse(
        await ask(
          userId,
          "select connections.take_sign_in($1, $2, $3, $4, $5::text::bytea) as answer",
          [...scopeParams(scope), `\\x${stateHash.toString("hex")}`],
        ),
      ),
    save: async (userId, scope, account) =>
      saveAnswer.parse(
        await ask(userId, "select connections.save($1, $2, $3, $4, $5::text::jsonb) as answer", [
          ...scopeParams(scope),
          JSON.stringify(account),
        ]),
      ),
    providerOf: async (userId, businessId, connectionId) =>
      z
        .string()
        .nullable()
        .parse(
          await ask(userId, "select connections.provider_of($1, $2) as answer", [
            businessId,
            connectionId,
          ]),
        ),
    saveSettings: async (userId, businessId, connectionId, settings) =>
      connectionRow
        .nullable()
        .parse(
          await ask(userId, "select connections.save_settings($1, $2, $3::text::jsonb) as answer", [
            businessId,
            connectionId,
            JSON.stringify(settings),
          ]),
        ),
    disconnect: async (userId, businessId, connectionId) =>
      disconnectAnswer.parse(
        await ask(userId, "select connections.disconnect($1, $2) as answer", [
          businessId,
          connectionId,
        ]),
      ),
  };
}

export function createWorkingConnections(db: Db): WorkingConnections {
  const ask = (text: string, params: readonly unknown[]) =>
    db.asSystem(async (query) => {
      const [row] = await query<{ answer: unknown }>(text, params);
      return row?.answer ?? null;
    });
  const yes = z.boolean();

  return {
    open: async (id) => openAnswer.parse(await ask("select connections.open($1) as answer", [id])),
    claimRenewal: async (id, version) =>
      yes.parse(await ask("select connections.claim_renewal($1, $2) as answer", [id, version])),
    saveRenewal: async (id, version, { sealedSecret, expiresAt }) =>
      yes.parse(
        await ask("select connections.save_renewal($1, $2, $3, $4) as answer", [
          id,
          version,
          sealedSecret,
          expiresAt,
        ]),
      ),
    reseal: async (id, oldSealed, newSealed) => {
      await ask("select connections.reseal($1, $2, $3) as answer", [id, oldSealed, newSealed]);
    },
    stopRenewal: async (id, version) => {
      await ask("select connections.stop_renewal($1, $2) as answer", [id, version]);
    },
    markBroken: async (id, version, reason) =>
      yes.parse(
        await ask("select connections.mark_broken($1, $2, $3) as answer", [id, version, reason]),
      ),
    markOk: async (id) => {
      await ask("select connections.mark_ok($1) as answer", [id]);
    },
  };
}
