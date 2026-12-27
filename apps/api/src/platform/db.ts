// Database access for adapters. Every call runs in one transaction as the caller, so auth.uid(),
// RLS, platform.can() and the audit log see the person, not the API (ADR 0014).
import { AsyncLocalStorage } from "node:async_hooks";
import postgres from "postgres";
import { z } from "zod";
import { AppError, permissionDenied } from "./errors";
import { createParamTypes } from "./param-types";

/** Runs one SQL text with $1..$n params. Never build SQL from input; pass it as a param. */
export type Query = <Row = Record<string, unknown>>(
  text: string,
  params?: readonly unknown[],
) => Promise<Row[]>;

export interface Db {
  asCaller<T>(userId: string, work: (query: Query) => Promise<T>): Promise<T>;
  /**
   * For timers: no person, so no token claims (auth.uid() is null, `platform.can` says no).
   * Only functions granted to jovi_api that need no caller may be called this way.
   */
  asSystem<T>(work: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Postgres writes "2026-12-14 00:20:00.123456+00"-style times; the API answers ISO UTC. */
export const utcTime = z.string().transform((value) => new Date(value).toISOString());

/** The claims Supabase would put on a signed-in request, for auth.uid() and RLS. */
export const callerClaims = (userId: string) =>
  JSON.stringify({ sub: userId, role: "authenticated" });

/** How long one call may run and wait for a lock; the same in every environment. */
export interface DbLimits {
  statementMs: number;
  lockMs: number;
}
export const defaultLimits: DbLimits = { statementMs: 10_000, lockMs: 3_000 };

/** The first statement of every call: who acts, and how long the call may take (ends with the transaction). */
const callSetup = (claims: string, limits: DbLimits) => ({
  text: "select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', '', true), set_config('statement_timeout', $2, true), set_config('lock_timeout', $3, true)",
  params: [claims, String(limits.statementMs), String(limits.lockMs)],
});
export const callerSetup = (userId: string, limits: DbLimits) =>
  callSetup(callerClaims(userId), limits);
/** Timers: empty claims, so auth.uid() is null; the same time limits as a caller. */
export const systemSetup = (limits: DbLimits) => callSetup("", limits);

/** True for the raw 42501 (inside a transaction, before it is mapped): the live rights said no. */
export const isRefusedByDb = (error: unknown) =>
  error instanceof postgres.PostgresError && error.code === "42501";

const lostCodes = new Set([
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "CONNECT_TIMEOUT",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  // Never connected. ENOTFOUND is not here: a wrong DATABASE_URL is our bug.
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EAI_AGAIN",
  // The server has no connection left to give.
  "53300",
  // The server stopped, crashed or is starting up.
  "57P01",
  "57P02",
  "57P03",
]);
/** True for the raw driver error. When it was lost at the commit, the write may have been saved. */
export const isConnectionLost = (error: unknown): error is Error & { code: string } =>
  error instanceof Error && lostCodes.has(String((error as { code?: unknown }).code));

const refusedByWall = new Map([
  [
    "passed_job",
    { code: "passed_job", message: "Only the business that sent this job can do this" },
  ],
]);

/**
 * Database errors we have an answer for. A lost connection is 503 (B844). 57014 (statement timeout) and 55P03 (lock timeout) mean the
 * database was too busy: answer 503, retry-safe. 42501 means the database's live rights said no while the
 * token still said yes (a stale token, B58): answer like the API's own check, never with the
 * database's message. JV409: a write the database refused for a reason of ours, with the code of the answer
 * as its detail (the wall around a copy, B661); only codes named here. Anything else goes on unchanged.
 */
export function mapDbError(error: unknown): unknown {
  if (isConnectionLost(error)) return connectionLost(error);
  if (!(error instanceof postgres.PostgresError)) return error;
  if (isRefusedByDb(error)) return permissionDenied(error);
  const refused = error.code === "JV409" && refusedByWall.get(error.detail ?? "");
  if (refused) {
    return new AppError({
      kind: "conflict",
      code: refused.code,
      message: refused.message,
      cause: error,
    });
  }
  if (error.code === "57014" || error.code === "55P03") return databaseBusy(error);
  return error;
}

const rethrowMapped = (error: unknown): never => {
  throw mapDbError(error);
};

// Function notices are not errors; the logger would only add noise.
const ignoreNotice = () => undefined;
const nothingToClose = async () => undefined;

// Marks the work of asCaller and asSystem, so a vendor port can refuse a call that would hold
// the connection open while it waits on the network (B175, platform/outside-transaction).
const transactionMark = new AsyncLocalStorage<true>();
const inTransaction = <T>(work: () => Promise<T>) => transactionMark.run(true, work);

/** True while the current work runs inside db.asCaller or db.asSystem. */
export const insideTransaction = () => transactionMark.getStore() === true;

/**
 * Pool options (B175). prepare: false because the Supabase transaction pooler (port 6543) can't
 * keep prepared statements between transactions; it also works on the session pooler and direct.
 */
export const postgresOptions = (maxConnections: number) => ({
  prepare: false,
  max: maxConnections,
  onnotice: ignoreNotice,
  // Seconds. The driver's own 30 is as long as Cloud Run lets a request live, so nobody would see the 503.
  connect_timeout: 10,
});

/**
 * Postgres's id of the type `text`. A named type saves a round trip: with `prepare: false` the driver
 * first asks the database for the type of every text it sends.
 */
const TEXT_OID = 25;

/** Connects as the limited role jovi_api (DATABASE_URL), at most `maxConnections` at a time (DB_MAX_CONNECTIONS). */
export function createPostgresDb(
  url: string,
  maxConnections: number,
  limits: DbLimits = defaultLimits,
): Db {
  const sql = postgres(url, postgresOptions(maxConnections));
  const paramTypes = createParamTypes((value, type) => sql.typed(value, type));
  const run = async <T>(
    setup: { text: string; params: string[] },
    work: (query: Query) => Promise<T>,
  ) =>
    (await sql
      .begin(async (tx) => {
        // As jovi_api even when the url names a bigger role (local postgres), so dev runs with
        // prod's grants. The legacy claim.sub would win in auth.uid(), so it is cleared.
        // Not awaited before the work: Postgres runs them in the order sent, so the first query of
        // the work travels with them. If one fails, Postgres refuses all that follow it.
        const ready = Promise.all([
          tx.unsafe("set local role jovi_api"),
          tx.unsafe(
            setup.text,
            setup.params.map((param) => sql.typed(param, TEXT_OID)),
          ),
        ]);
        const query: Query = async (text, params = []) =>
          (await paramTypes.run(
            (sent, values) => tx.unsafe(sent, values as postgres.ParameterOrJSON<never>[]),
            text,
            params,
          )) as never;
        const worked = inTransaction(async () => work(query));
        // Its failure is given below, after the setup's own, which would be the reason for it.
        worked.catch(() => undefined);
        await ready;
        return worked;
      })
      .catch(rethrowMapped)) as T;
  return {
    asCaller: (userId, work) => run(callerSetup(userId, limits), work),
    asSystem: (work) => run(systemSetup(limits), work),
    close: () => sql.end({ timeout: 5 }),
  };
}

/** 57014 or 55P03: the call hit its time limit. Nothing was saved, so the app may retry. */
const databaseBusy = (cause: unknown) =>
  new AppError({
    kind: "unavailable",
    code: "database_busy",
    message: "Try again in a moment",
    cause,
  });

/**
 * The apps know `internal_error` as "it may have worked", which is true for a write lost at the commit
 * (B844). The message is for our logs and the queue's last error: a 5xx answer hides it.
 */
const connectionLost = (cause: Error & { code: string }) =>
  new AppError({
    kind: "unavailable",
    code: "internal_error",
    message: `The database connection was lost (${cause.code})`,
    cause,
  });

/** Deny by default: with no DATABASE_URL every call that needs the database answers 503. */
export const unavailableDb: Db = {
  asCaller: async () => {
    throw new AppError({
      kind: "unavailable",
      code: "database_unavailable",
      message: "The database is not set up",
    });
  },
  asSystem: async () => {
    throw new AppError({
      kind: "unavailable",
      code: "database_unavailable",
      message: "The database is not set up",
    });
  },
  close: nothingToClose,
};

/** For tests: the error Postgres raises when its live rights refuse the caller (42501). */
export const dbRefused = (message = "permission denied") =>
  new postgres.PostgresError({ code: "42501", message });

export interface FakeDbCall {
  userId: string;
  text: string;
  params: readonly unknown[];
}

/** For tests: answers every query with `answer(text, params)` and keeps the calls. */
export function createFakeDb(answer: (text: string, params: readonly unknown[]) => unknown[]) {
  const calls: FakeDbCall[] = [];
  const db: Db & { calls: FakeDbCall[] } = {
    calls,
    asCaller: async (userId, work) => {
      try {
        return await inTransaction(() =>
          work(async (text, params = []) => {
            calls.push({ userId, text, params });
            return answer(text, params) as never;
          }),
        );
      } catch (error) {
        throw mapDbError(error);
      }
    },
    asSystem: async (work) => {
      try {
        return await inTransaction(() =>
          work(async (text, params = []) => {
            calls.push({ userId: "system", text, params });
            return answer(text, params) as never;
          }),
        );
      } catch (error) {
        throw mapDbError(error);
      }
    },
    close: nothingToClose,
  };
  return db;
}
