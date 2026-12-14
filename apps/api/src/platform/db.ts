// Database access for adapters. Every call runs in one transaction as the caller, so auth.uid(),
// RLS, platform.can() and the audit log see the person, not the API (ADR 0014).
import postgres from "postgres";
import { z } from "zod";
import { AppError, permissionDenied } from "./errors";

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

/**
 * Postgres errors the caller caused. 42501 means the database's live rights said no while the
 * token still said yes (a stale token, B58): answer like the API's own check, never with the
 * database's message. Anything else goes on unchanged.
 */
export function mapDbError(error: unknown): unknown {
  if (error instanceof postgres.PostgresError && error.code === "42501") {
    return permissionDenied(error);
  }
  return error;
}

const rethrowMapped = (error: unknown): never => {
  throw mapDbError(error);
};

// Function notices are not errors; the logger would only add noise.
const ignoreNotice = () => undefined;
const nothingToClose = async () => undefined;

/**
 * Connects as the limited role jovi_api (DATABASE_URL). prepare: false because the Supabase
 * transaction pooler can't keep prepared statements between transactions.
 */
export function createPostgresDb(url: string, maxConnections = 5): Db {
  const sql = postgres(url, { prepare: false, max: maxConnections, onnotice: ignoreNotice });
  const run = async <T>(claims: string, work: (query: Query) => Promise<T>) =>
    (await sql
      .begin(async (tx) => {
        // As jovi_api even when the url names a bigger role (local postgres), so dev runs with
        // prod's grants. The legacy claim.sub would win in auth.uid(), so it is cleared.
        await tx.unsafe("set local role jovi_api");
        await tx.unsafe(
          "select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', '', true)",
          [claims],
        );
        const query: Query = async (text, params = []) =>
          (await tx.unsafe(text, params as postgres.ParameterOrJSON<never>[])) as never;
        return work(query);
      })
      .catch(rethrowMapped)) as T;
  return {
    asCaller: (userId, work) => run(callerClaims(userId), work),
    asSystem: (work) => run("", work),
    close: () => sql.end({ timeout: 5 }),
  };
}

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
        return await work(async (text, params = []) => {
          calls.push({ userId, text, params });
          return answer(text, params) as never;
        });
      } catch (error) {
        throw mapDbError(error);
      }
    },
    asSystem: async (work) => {
      try {
        return await work(async (text, params = []) => {
          calls.push({ userId: "system", text, params });
          return answer(text, params) as never;
        });
      } catch (error) {
        throw mapDbError(error);
      }
    },
    close: nothingToClose,
  };
  return db;
}
