// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Harness", login role's rights).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "./index";

const migrationsDir = resolve(__dirname, "../../../../../supabase/migrations");
const apiDir = resolve(__dirname, "../../..");

/** Reads what each migration creates, so the check follows new migrations by itself. */
function readMigrations() {
  return readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => ({ file, text: readFileSync(join(migrationsDir, file), "utf8") }));
}

const tablesCreated = (text: string) =>
  [...text.matchAll(/create table (?:if not exists )?([a-z_]+\.[a-z_]+)/gi)].map(
    (m) => m[1] as string,
  );
const tablesDropped = (text: string) =>
  [...text.matchAll(/drop table (?:if exists )?([a-z_]+\.[a-z_]+)/gi)].map((m) => m[1] as string);
// Creates and drops in file order; a dropped function has no body (null) until made again.
const functionBodies = (text: string) =>
  [
    ...text.matchAll(
      /create (?:or replace )?function\s+([a-z_]+\.[a-z_]+)\s*\([\s\S]*?\bas\s+(\$[a-z_]*\$)([\s\S]*?)\2|drop function (?:if exists )?([a-z_]+\.[a-z_]+)/gi,
    ),
  ].map((m) =>
    m[4] ? { name: m[4] as string, body: null } : { name: m[1] as string, body: m[3] as string },
  );

/** Each function's body after the last migration; dropped ones are left out. */
function lastFunctionBodies(migrations: { text: string }[]) {
  const lastBody = new Map<string, string>();
  for (const m of migrations)
    for (const f of functionBodies(m.text))
      if (f.body === null) lastBody.delete(f.name);
      else lastBody.set(f.name, f.body);
  return lastBody;
}

// Sees the whole cluster (pg_database, pg_roles) while other test databases come and go.
let watcher: TestDb;

beforeAll(async () => {
  watcher = await startTestDb();
});

afterAll(async () => {
  await watcher?.stop();
});

const databaseExists = async (name: string) =>
  (await watcher.admin`select 1 from pg_database where datname = ${name}`).length > 0;
const roleExists = async (name: string) =>
  (await watcher.admin`select 1 from pg_roles where rolname = ${name}`).length > 0;

describe("startTestDb", () => {
  it("given a test database is started, when it is ready, then every migration in supabase/migrations is applied in file order", async () => {
    const migrations = readMigrations();
    const dropped = new Set(migrations.flatMap((m) => tablesDropped(m.text)));
    const tables = migrations.flatMap((m) => tablesCreated(m.text)).filter((t) => !dropped.has(t));
    const lastBody = lastFunctionBodies(migrations);

    const missing: string[] = [];
    for (const table of tables) {
      const [row] = await watcher.admin`select to_regclass(${table}) is not null as found`;
      if (!row?.found) missing.push(table);
    }
    const stale: string[] = [];
    for (const [name, body] of lastBody) {
      const [schema, fn] = name.split(".");
      const rows = await watcher.admin`
        select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = ${schema as string} and p.proname = ${fn as string}`;
      if (!rows.some((r) => r.prosrc === body)) stale.push(name);
    }

    expect(tables.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
    expect(stale).toEqual([]);
  });

  it("given two test databases started at once, when each adds a user, then neither sees the other's user", async () => {
    const [one, two] = await Promise.all([startTestDb(), startTestDb()]);
    try {
      const [oneUser, twoUser] = await Promise.all([
        one.signUp("+15125550111"),
        two.signUp("+15125550112"),
      ]);

      const oneSees = await one.admin`select id from auth.users`;
      const twoSees = await two.admin`select id from auth.users`;

      expect(one.name).not.toBe(two.name);
      expect(one.loginRole).not.toBe(two.loginRole);
      expect(oneSees.map((r) => r.id)).toEqual([oneUser]);
      expect(twoSees.map((r) => r.id)).toEqual([twoUser]);
    } finally {
      await Promise.all([one.stop(), two.stop()]);
    }
  });

  it("given a test database is stopped, when the cluster is checked, then its database and its login role are gone", async () => {
    const db = await startTestDb();
    db.openDb();
    const before = {
      database: await databaseExists(db.name),
      role: await roleExists(db.loginRole),
    };

    await db.stop();

    expect(before).toEqual({ database: true, role: true });
    expect(await databaseExists(db.name)).toBe(false);
    expect(await roleExists(db.loginRole)).toBe(false);
  });

  it("given a test fails, when the file ends, then its database and login role are still dropped", async () => {
    const dir = mkdtempSync(join(tmpdir(), "jovi-test-db-"));
    const out = join(dir, "names.json");
    writeFileSync(
      join(dir, "fails.db.test.ts"),
      `import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from ${JSON.stringify(join(__dirname, "index.ts"))};
let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb();
  writeFileSync(${JSON.stringify(out)}, JSON.stringify({ name: db.name, loginRole: db.loginRole }));
});
afterAll(async () => { await db?.stop(); });
it("fails on purpose", () => { expect(1).toBe(2); });
`,
    );

    const run = spawnSync(join(apiDir, "node_modules/.bin/vitest"), ["run", "--root", dir], {
      cwd: apiDir,
      encoding: "utf8",
      timeout: 120_000,
    });
    const names = JSON.parse(readFileSync(out, "utf8")) as { name: string; loginRole: string };

    expect(run.status).not.toBe(0);
    expect(await databaseExists(names.name)).toBe(false);
    expect(await roleExists(names.loginRole)).toBe(false);
  });
});

describe("the login role", () => {
  it("given the login role, when its attributes are read, then it can log in, is not superuser, cannot create roles or databases, does not bypass RLS, does not inherit, and is a member of jovi_api only", async () => {
    const role = watcher.loginRole;

    const [attributes] = await watcher.admin`
      select rolcanlogin, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolinherit
        from pg_roles where rolname = ${role}`;
    const memberOf = await watcher.admin`
      select g.rolname from pg_auth_members m
        join pg_roles g on g.oid = m.roleid
        join pg_roles u on u.oid = m.member
       where u.rolname = ${role}`;

    expect(attributes).toEqual({
      rolcanlogin: true,
      rolsuper: false,
      rolcreaterole: false,
      rolcreatedb: false,
      rolbypassrls: false,
      rolinherit: false,
    });
    expect(memberOf.map((r) => r.rolname)).toEqual(["jovi_api"]);
  });

  it("given jovi_api before and after a run, when its attributes are read, then it is still nologin", async () => {
    const canLogin = async () =>
      (await watcher.admin`select rolcanlogin from pg_roles where rolname = 'jovi_api'`)[0]
        ?.rolcanlogin;
    const before = await canLogin();

    const run = await startTestDb();
    const during = await canLogin();
    await run.stop();
    const after = await canLogin();

    expect([before, during, after]).toEqual([false, false, false]);
  });

  it("given openDb() twice, when each runs select pg_backend_pid() inside asCaller, then the pids differ (two connections)", async () => {
    const userId = await watcher.signUp("+15125550121");
    const first = watcher.openDb(1);
    const second = watcher.openDb(1);
    const pid = (query: Parameters<Parameters<typeof first.asCaller>[1]>[0]) =>
      query<{ pid: number }>("select pg_backend_pid() as pid").then((rows) => rows[0]?.pid);

    // Both transactions stay open together, so one shared connection could not answer both.
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => {
      release = done;
    });
    const firstPid = first.asCaller(userId, async (query) => {
      const value = await pid(query);
      await held;
      return value;
    });
    const secondPid = await second.asCaller(userId, pid);
    release();

    expect(await firstPid).toBeTypeOf("number");
    expect(secondPid).toBeTypeOf("number");
    expect(await firstPid).not.toBe(secondPid);
  });

  it("given the login role after set role jovi_api, when it inserts into jobs.jobs or reads auth.users directly, then Postgres refuses with 42501", async () => {
    const sql = postgres(watcher.loginUrl, { max: 1, prepare: false, onnotice: () => undefined });
    const codeOf = (statement: string) =>
      sql
        .begin(async (tx) => {
          await tx.unsafe("set local role jovi_api");
          await tx.unsafe(statement);
        })
        .then(
          () => "allowed",
          (error: { code?: string }) => error.code,
        );

    try {
      const insert = await codeOf("insert into jobs.jobs default values");
      const read = await codeOf("select id from auth.users");

      expect(insert).toBe("42501");
      expect(read).toBe("42501");
    } finally {
      await sql.end({ timeout: 5 });
    }
  });
});
