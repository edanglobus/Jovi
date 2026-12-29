// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Harness", login role's rights).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

/** Table names in file order: `{ name, dropped }`. */
const tableChanges = (text: string) =>
  [...text.matchAll(/(create|drop) table (?:if (?:not )?exists )?([a-z_]+\.[a-z_]+)/gi)].map(
    (m) => ({ name: (m[2] as string).toLowerCase(), dropped: m[1]?.toLowerCase() === "drop" }),
  );

/** Splits on commas outside parentheses, so `numeric(10, 2)` stays whole. */
function splitParams(params: string) {
  const parts: string[] = [];
  let depth = 0;
  let part = "";
  for (const char of params) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) {
      parts.push(part);
      part = "";
    } else part += char;
  }
  return [...parts, part];
}

/** `in name type default x` to `type`; out params are not part of a signature (null). */
function paramType(param: string) {
  const words = param
    .replace(/\s+(default\b|=)[\s\S]*$/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const mode = words[0]?.toLowerCase();
  if (mode === "out") return null;
  if (mode === "in" || mode === "inout" || mode === "variadic") words.shift();
  if (words.length > 1) words.shift();
  return words.length > 0 ? words.join(" ").toLowerCase() : null;
}

/** Param list to the argument types to_regprocedure wants. */
const argTypes = (params: string) =>
  splitParams(params)
    .map(paramType)
    .filter((type) => type !== null)
    .join(", ");

// Creates and drops in file order. A drop with no argument list drops every overload.
const functionChanges = (text: string) =>
  [
    ...text.matchAll(
      /create (?:or replace )?function\s+([a-z_]+\.[a-z_]+)\s*\(([^;]*?)\)\s*returns\b[\s\S]*?\bas\s+(\$[a-z_]*\$)([\s\S]*?)\3|drop function (?:if exists )?([a-z_]+\.[a-z_]+)\s*(?:\(([^;]*?)\))?/gi,
    ),
  ].map((m) =>
    m[5]
      ? {
          name: (m[5] as string).toLowerCase(),
          signature:
            m[6] === undefined ? null : `${(m[5] as string).toLowerCase()}(${argTypes(m[6])})`,
          body: null,
        }
      : {
          name: (m[1] as string).toLowerCase(),
          signature: `${(m[1] as string).toLowerCase()}(${argTypes(m[2] as string)})`,
          body: m[4] as string,
        },
  );

/** What the migrations leave: live tables and function bodies by signature, and what is gone. */
function finalState(migrations: { text: string }[]) {
  const tables = new Set<string>();
  const droppedTables = new Set<string>();
  const bodies = new Map<string, string>();
  const droppedFunctions = new Set<string>();
  for (const m of migrations) {
    for (const t of tableChanges(m.text)) {
      if (t.dropped) {
        tables.delete(t.name);
        droppedTables.add(t.name);
      } else {
        tables.add(t.name);
        droppedTables.delete(t.name);
      }
    }
    for (const f of functionChanges(m.text)) {
      if (f.body !== null) {
        bodies.set(f.signature as string, f.body);
        droppedFunctions.delete(f.signature as string);
        continue;
      }
      const gone = f.signature
        ? [f.signature]
        : [...bodies.keys()].filter((key) => key.startsWith(`${f.name}(`));
      for (const key of gone) {
        bodies.delete(key);
        droppedFunctions.add(key);
      }
    }
  }
  return { tables, droppedTables, bodies, droppedFunctions };
}

// Sees the whole cluster (pg_database, pg_roles) while other test databases come and go.
let watcher: TestDb;

beforeAll(async () => {
  watcher = await startTestDb();
});

afterAll(async () => {
  await watcher?.stop();
});

const regclass = async (name: string) =>
  Boolean((await watcher.admin`select to_regclass(${name}) is not null as found`)[0]?.found);
const prosrc = async (signature: string) =>
  (await watcher.admin`select prosrc from pg_proc where oid = to_regprocedure(${signature})`)[0]
    ?.prosrc as string | undefined;

async function filterAsync<T>(items: T[], keep: (item: T) => Promise<boolean>) {
  const kept: T[] = [];
  for (const item of items) if (await keep(item)) kept.push(item);
  return kept;
}

const databaseExists = async (name: string) =>
  (await watcher.admin`select 1 from pg_database where datname = ${name}`).length > 0;
const readyDatabases = async () =>
  (
    await watcher.admin`select datname from pg_database where datname ~ '^jovi_api_ready_' order by 1`
  ).map((row) => row.datname as string);
const roleExists = async (name: string) =>
  (await watcher.admin`select 1 from pg_roles where rolname = ${name}`).length > 0;

describe("startTestDb", () => {
  it("given a test database is started, when it is ready, then every migration in supabase/migrations is applied in file order", async () => {
    const { tables, droppedTables, bodies, droppedFunctions } = finalState(readMigrations());

    const missing = await filterAsync([...tables], async (t) => !(await regclass(t)));
    const stale = await filterAsync(
      [...bodies],
      async ([signature, body]) => (await prosrc(signature)) !== body,
    );
    const stillThere = [
      ...(await filterAsync([...droppedTables], regclass)),
      ...(await filterAsync(
        [...droppedFunctions],
        async (signature) => (await prosrc(signature)) !== undefined,
      )),
    ];

    expect(tables.size).toBeGreaterThan(0);
    expect(bodies.size).toBeGreaterThan(0);
    expect(missing).toEqual([]);
    expect(stale.map(([signature]) => signature)).toEqual([]);
    expect(stillThere).toEqual([]);
  });

  it("given a ready database for the same migrations, when a test database starts, then it is a copy, with every migration applied", async () => {
    const [ready] = await readyDatabases();
    // A mark only a copy can have.
    const mark = postgres(process.env.TEST_DATABASE_URL as string, { database: ready, max: 1 });
    await mark`create table public.copied_from_ready ()`;
    await mark.end({ timeout: 5 });

    const db = await startTestDb();
    try {
      const [copy] = await db.admin`select to_regclass('public.copied_from_ready') as mark`;
      expect(copy?.mark).toBe("copied_from_ready");
    } finally {
      await db.stop();
      const clean = postgres(process.env.TEST_DATABASE_URL as string, { database: ready, max: 1 });
      await clean`drop table public.copied_from_ready`;
      await clean.end({ timeout: 5 });
    }
  });

  it("given a migration changed, when a test database starts, then a new ready database is made and the old one is dropped", async () => {
    const [current] = await readyDatabases();
    const old = "jovi_api_ready_000000000000";
    await watcher.admin.unsafe(`create database ${old}`);
    // As if the migrations changed: no ready database has their fingerprint.
    await watcher.admin.unsafe(`drop database ${current}`);

    const db = await startTestDb();
    await db.stop();

    expect(await readyDatabases()).toEqual([current]);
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
    try {
      await failingRunIsCleanedUp(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    "postgres://postgres@db.example.com:5432/postgres",
    "postgres://postgres@10.0.0.5/postgres",
    "postgres:///postgres?host=db.example.com",
    "postgres://postgres@localhost,db.example.com/postgres",
  ])(
    "given TEST_DATABASE_URL %s, when a test database starts, then it refuses the remote host before connecting",
    async (url) => {
      const saved = process.env.TEST_DATABASE_URL;
      process.env.TEST_DATABASE_URL = url;
      try {
        await expect(startTestDb()).rejects.toThrow(/only a local database/);
      } finally {
        process.env.TEST_DATABASE_URL = saved;
      }
    },
  );
});

/** Runs a test file that fails on purpose and checks its database and role are dropped. */
async function failingRunIsCleanedUp(dir: string) {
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
}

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
