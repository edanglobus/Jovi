// A throwaway database for API tests against real Postgres, run as a login copy of jovi_api.
// Test code only: production code never imports it (spec 2026-12-14-2030-db-api-tests).
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { readBusinessesClaim } from "@jovi/shared";
import postgres from "postgres";
import { type AppDeps, createApp } from "../../app";
import { createPostgresDb, type Db } from "../db";
import { type Caller, rejectAllTokens } from "../http";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { noWait } from "./no-wait";

const repoRoot = resolve(__dirname, "../../../../..");
const stubFile = join(repoRoot, "scripts/db/supabase-stub.sql");
const migrationsDir = join(repoRoot, "supabase/migrations");
// Roles are per cluster: runs started at once take turns at the migrations that create them.
const SETUP_LOCK = 7_712_049;
// Same search path as Supabase and scripts/db-test.sh.
const SEARCH_PATH = '"$user", public, extensions';

export interface TestDb {
  /** The throwaway database, `jovi_api_test_<random>`. */
  name: string;
  /** The throwaway login role, member of jovi_api only. */
  loginRole: string;
  /** Connects as the login role over TCP, with its random password. */
  loginUrl: string;
  /** Superuser connection to the test database: setup and checks only, never for the app. */
  admin: postgres.Sql;
  /** A real Db as the login role; each call is its own pool. */
  openDb(maxConnections?: number): Db;
  /** The HTTP app on this database; tokens come from `tokenFor`. */
  app(deps?: Partial<AppDeps>): ReturnType<typeof createApp>;
  /** Adds a signed-up person: a confirmed phone in auth.users and their identity user (B132, B38 joins need one); gives their id. */
  signUp(phone: string): Promise<string>;
  /** What Supabase would sign now (the real token hook). Stays as it is when data changes later. */
  tokenFor(userId: string): Promise<{ bearer: string; caller: Caller }>;
  /** Runs the migrations `stopBefore` held back (none: does nothing). */
  migrateRest(): Promise<void>;
  /** Closes every pool, drops the database and the login role. */
  stop(): Promise<void>;
}

function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. pnpm test:db needs a Postgres superuser url, e.g. postgres:///postgres?host=/var/run/postgresql",
    );
  }
  refuseRemoteHost(url);
  return url;
}

const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** The harness drops databases and roles as superuser: never let it reach a shared server. */
function refuseRemoteHost(url: string) {
  let hosts: string[];
  try {
    const parsed = new URL(url);
    const named = [...parsed.searchParams.getAll("host"), decodeURIComponent(parsed.hostname)];
    // No host anywhere: postgres.js falls back to PGHOST, then localhost.
    hosts = named
      .flatMap((host) => host.split(","))
      .filter(Boolean)
      .concat(named.some(Boolean) ? [] : [process.env.PGHOST ?? "localhost"]);
  } catch {
    throw new Error("TEST_DATABASE_URL is not a valid postgres url.");
  }
  const remote = hosts.filter((host) => !host.startsWith("/") && !localHosts.has(host));
  if (remote.length > 0) {
    throw new Error(
      `TEST_DATABASE_URL may point at only a local database (a unix socket, localhost, 127.0.0.1 or ::1), not ${remote.join(", ")}.`,
    );
  }
}

/** The login role connects over TCP (peer auth on the socket would refuse it). */
function tcpPort(url: string) {
  const parsed = new URL(url);
  return parsed.searchParams.get("port") ?? (parsed.port || process.env.PGPORT || "5432");
}

const quiet = { onnotice: () => undefined, prepare: false } as const;

function migrationFiles() {
  return readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => join(migrationsDir, file));
}

/**
 * Runs every migration once into a database that test databases are copied from: a copy takes a
 * tenth of the time. Its name holds a fingerprint of the files, so a changed migration makes a new
 * one. Call under SETUP_LOCK, and never keep a connection to it: Postgres would refuse the copy.
 */
async function readyDatabase(cluster: postgres.Sql, url: string) {
  const texts = [stubFile, ...migrationFiles()].map((file) => readFileSync(file, "utf8"));
  const hash = createHash("sha256").update(JSON.stringify(texts)).digest("hex").slice(0, 12);
  const name = `jovi_api_ready_${hash}`;
  const found = await cluster<{ datname: string }[]>`
    select datname from pg_database where datname ~ '^jovi_api_ready_'`;
  if (found.some((row) => row.datname === name)) return name;

  // Old fingerprints, and one a killed run left half done.
  for (const { datname } of found) {
    await cluster.unsafe(`drop database if exists ${datname} with (force)`);
  }
  const half = `${name}_half`;
  await cluster.unsafe(`create database ${half}`);
  await cluster.unsafe(`alter database ${half} set search_path = ${SEARCH_PATH}`);
  const sql = postgres(url, { ...quiet, database: half, max: 1 });
  try {
    for (const text of texts) await sql.unsafe(text).simple();
  } finally {
    await sql.end({ timeout: 5 });
  }
  // The final name only once it is whole.
  await cluster.unsafe(`alter database ${half} rename to ${name}`);
  return name;
}

export interface TestDbOptions {
  /**
   * Holds back this migration (a file name prefix, e.g. its version) and every later one, so a
   * test can write rows as they were before it and then run `migrateRest`. For a one-off data
   * step a migration drops after its run.
   */
  stopBefore?: string;
}

export async function startTestDb({ stopBefore }: TestDbOptions = {}): Promise<TestDb> {
  const url = testDatabaseUrl();
  const all = migrationFiles();
  const cut =
    stopBefore === undefined ? all.length : all.findIndex((file) => basename(file) >= stopBefore);
  if (cut === -1) throw new Error(`No migration at or after ${stopBefore} to stop before.`);
  const migrationsNow = all.slice(0, cut);
  let held = all.slice(cut);
  const suffix = randomBytes(6).toString("hex");
  const name = `jovi_api_test_${suffix}`;
  const loginRole = `jovi_api_login_${suffix}`;
  const password = randomBytes(24).toString("hex");
  const loginUrl = `postgres://${loginRole}:${password}@127.0.0.1:${tcpPort(url)}/${name}`;

  const cluster = postgres(url, { ...quiet, max: 1 });
  try {
    await cluster`select 1`;
  } catch (error) {
    await cluster.end({ timeout: 1 });
    throw new Error(`Cannot reach the database in TEST_DATABASE_URL: ${(error as Error).message}`);
  }

  const admin = postgres(url, { ...quiet, database: name, max: 2 });
  const pools: Db[] = [];
  let appDb: Db | undefined;

  const drop = async () => {
    await Promise.all(pools.map((pool) => pool.close()));
    await admin.end({ timeout: 5 });
    await cluster.unsafe(`drop database if exists ${name} with (force)`);
    await cluster.unsafe(`drop role if exists ${loginRole}`);
    await cluster.end({ timeout: 5 });
  };

  try {
    await cluster`select pg_advisory_lock(${SETUP_LOCK})`;
    try {
      const ready = held.length === 0 ? await readyDatabase(cluster, url) : undefined;
      await cluster.unsafe(`create database ${name}${ready ? ` template ${ready}` : ""}`);
      // Database settings are not copied.
      await cluster.unsafe(`alter database ${name} set search_path = ${SEARCH_PATH}`);
      if (!ready) {
        for (const file of [stubFile, ...migrationsNow]) {
          await admin.unsafe(readFileSync(file, "utf8")).simple();
        }
      }
      await cluster.begin(async (tx) => {
        // Keeps the plain password out of the server log, whatever the cluster logs.
        await tx.unsafe("set local log_statement = 'none'");
        await tx.unsafe("set local log_min_duration_statement = -1");
        await tx.unsafe(
          `create role ${loginRole} login noinherit nosuperuser nocreatedb nocreaterole nobypassrls password '${password}'`,
        );
        await tx.unsafe(`grant jovi_api to ${loginRole}`);
      });
    } finally {
      await cluster`select pg_advisory_unlock(${SETUP_LOCK})`;
    }
  } catch (error) {
    // Keep both: the setup error explains the run, the cleanup error what was left behind.
    const cleanupError = await drop().then(
      () => undefined,
      (failure: unknown) => failure,
    );
    if (cleanupError === undefined) throw error;
    throw new AggregateError(
      [error, cleanupError],
      `Test database setup failed: ${(error as Error).message}`,
    );
  }

  const tokens = new Map<string, Caller>();
  const openDb = (maxConnections = 5) => {
    const db = createPostgresDb(loginUrl, maxConnections);
    pools.push(db);
    return db;
  };

  return {
    name,
    loginRole,
    loginUrl,
    admin,
    openDb,
    migrateRest: async () => {
      const files = held;
      held = [];
      for (const file of files) {
        await admin.unsafe(readFileSync(file, "utf8")).simple();
      }
    },
    app: (deps = {}) => {
      appDb ??= openDb();
      return createApp({
        logger: createLogger("fatal"),
        errorReporter: createFakeErrorReporter(),
        verifyToken: async (token) => tokens.get(token) ?? rejectAllTokens(token),
        db: appDb,
        sleep: noWait,
        ...deps,
      });
    },
    signUp: async (phone) => {
      const id = randomUUID();
      // Supabase keeps auth phones without the plus.
      await admin`
        insert into auth.users (id, phone, phone_confirmed_at)
        values (${id}, ${phone.replace(/^\+/, "")}, now())`;
      await admin`insert into identity.users (id, phone) values (${id}, ${phone})`;
      return id;
    },
    tokenFor: async (userId) => {
      const event = { user_id: userId, claims: { sub: userId, role: "authenticated" } };
      const [row] = await admin<
        { result: { claims: { businesses?: unknown; businesses_truncated?: unknown } } }[]
      >`
        select identity.custom_access_token_hook(${admin.json(event)}) as result`;
      const caller: Caller = {
        userId,
        businesses: readBusinessesClaim(row?.result.claims.businesses),
        businessesTruncated: row?.result.claims.businesses_truncated === true,
      };
      const bearer = `test-${randomUUID()}`;
      tokens.set(bearer, caller);
      return { bearer, caller };
    },
    stop: drop,
  };
}
