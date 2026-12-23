// The backups' read-only login on a local Postgres and a fake Google Storage. Run by
// `pnpm test:restore` (same needs as restore.db.test.mjs). Logs in over TCP (127.0.0.1): there a
// plain Postgres checks passwords, on the socket it does not.
// Spec: agent-os/specs/2026-12-22-2102-backup-read-only-login,
// agent-os/specs/2026-12-23-0006-backup-files-read-only
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { fakeGcs } from "../backup/fake-gcs.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const prefix = `jovi_login_test_${process.pid}_`;
const source = `${prefix}src`;
// Roles belong to the whole server, so each run has its own names.
const owner = `${prefix}owner`;
const login = `${prefix}ro`;
const ownerPassword = "owner-hunter2-password";
const password = "login-hunter2-first";
const publishableKey = "sb_publishable_login_test";
const storageKey = "storage-hunter2-first";
const work = mkdtempSync(join(tmpdir(), "jovi-login-test-"));
const month = new Date().toISOString().slice(0, 7);
const { NODE_TEST_CONTEXT, ...baseEnv } = process.env;
const superuser = {
  PGHOST: process.env.PGHOST || "/var/run/postgresql",
  PGPORT: process.env.PGPORT || "5432",
  PGUSER: process.env.PGUSER || process.env.USER || "root",
};
const DENIED = /permission denied/;

function run(command, args, { db = "postgres", env = {} } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...baseEnv, ...superuser, PGDATABASE: db, ...env },
  });
  return { code: result.status, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function must(command, args, options) {
  const { code, out } = run(command, args, options);
  assert.equal(code, 0, `${command}: ${out.slice(-2000)}`);
  return out.trim();
}

/** Runs SQL as the superuser. */
const psql = (db, sql) => must("psql", ["-qAtX", "-v", "ON_ERROR_STOP=1", "-c", sql], { db });

/** Env to log in over TCP, where the password counts. */
const as = (user, secret) => ({
  PGHOST: "127.0.0.1",
  PGUSER: user,
  PGPASSWORD: secret,
  PGDATABASE: source,
});

/** Can the read-only login get in with this password? */
const opens = (secret) =>
  run("psql", ["-qAtX", "-c", "select 1"], { env: as(login, secret) }).code === 0;

const exists = (role) =>
  psql("postgres", `select count(*) from pg_roles where rolname = '${role}'`) === "1";

/** Runs a node script. Async: the fake servers live in this process. */
function node(args, env) {
  return new Promise((done) => {
    execFile(
      "node",
      args,
      { cwd: root, env: { ...baseEnv, PGPORT: superuser.PGPORT, ...env } },
      (error, stdout, stderr) => done({ code: error?.code ?? 0, out: `${stdout}${stderr}` }),
    );
  });
}

/**
 * A folder with a psql and pg_dump that act like Supabase's pooler: users are `<role>.<ref>`, and
 * the first `refuse` tries of the read-only login are refused. They keep what psql was given and
 * the statements the server got (Postgres sends those back as LOG lines, see makeOwner).
 */
function fakePooler(refuse) {
  const dir = mkdtempSync(join(work, "pooler-"));
  for (const tool of ["psql", "pg_dump"]) {
    const real = must("bash", ["-c", `command -v ${tool}`]);
    writeFileSync(
      join(dir, tool),
      `#!/bin/bash
case "$PGUSER" in
  *.testref) export PGUSER="\${PGUSER%.testref}" ;;
  *) echo "FATAL: no tenant in the user name" >&2; exit 2 ;;
esac
printf '%s\\n' "$*" >>"${dir}/sent"
if [ "$PGUSER" = "${login}" ]; then
  echo x >>"${dir}/tries"
  if [ "$(wc -l <"${dir}/tries")" -le ${refuse} ]; then
    echo "FATAL: password authentication failed" >&2; exit 2
  fi
fi
err="$(mktemp "${dir}/err-XXXXXX")"
"${real}" "$@" 2>"$err"
code=$?
cat "$err" >>"${dir}/sent"
grep -v '^LOG:' "$err" >&2
exit $code
`,
      { mode: 0o755 },
    );
  }
  const read = (name) => (existsSync(join(dir, name)) ? readFileSync(join(dir, name), "utf8") : "");
  return {
    path: `${dir}:${process.env.PATH}`,
    sent: () => read("sent"),
    tries: () => read("tries").split("\n").filter(Boolean).length,
  };
}

/**
 * Runs login.mjs like the job does: PG* is the owner, BACKUP_PGUSER (`<role>.<ref>`) and
 * BACKUP_PGPASSWORD the login to make, BACKUP_STORAGE_KEY the key to store and check. `lets`: what
 * Storage wrongly allows, see fakeKeyStorage. `unset`: a setting the job does not get.
 */
async function makeLogin({
  secret = password,
  by = owner,
  refuse = 0,
  key = storageKey,
  lets = "nothing",
  unset,
} = {}) {
  const pooler = fakePooler(refuse);
  keyStorage.start(lets);
  const env = {
    ...as(`${by}.testref`, ownerPassword),
    BACKUP_PGUSER: `${login}.testref`,
    BACKUP_PGPASSWORD: secret,
    BACKUP_STORAGE_KEY: key,
    SUPABASE_PUBLISHABLE_KEY: publishableKey,
    SUPABASE_URL: keyStorage.url,
    WAIT_TRIES: "3",
    WAIT_SECONDS: "0",
    PATH: pooler.path,
  };
  if (unset) delete env[unset];
  const result = await node(["scripts/backup/login.mjs"], env);
  return { ...result, sent: pooler.sent(), tries: pooler.tries(), asked: keyStorage.asked() };
}

/** For tests that only need the login to be there. */
async function givenTheLogin() {
  const { code, out } = await makeLogin();
  assert.equal(code, 0, `login.mjs did not make the login: ${out.slice(-2000)}`);
}

/** An owner like Supabase's `postgres`. Its sessions get each statement back as a LOG line. */
function makeOwner(name, { bypass = "bypassrls", admin = "with admin option" } = {}) {
  psql(
    "postgres",
    `create role ${name} login createrole createdb ${bypass} password '${ownerPassword}';
     grant pg_read_all_data to ${name} ${admin};
     alter role ${name} set log_statement = 'all';
     alter role ${name} set client_min_messages = 'log';`,
  );
}

/** Makes another role own every schema named, and what is in it. */
const giveAway = (schemas, role) => `
do $$
declare thing record;
begin
  for thing in select format('alter table %s owner to ${role}', c.oid::regclass) as sql
                 from pg_class c where c.relnamespace::regnamespace::text in (${schemas})
                  and c.relkind in ('r', 'p') loop
    execute thing.sql;
  end loop;
  for thing in select format('alter schema %I owner to ${role}', nspname) as sql
                 from pg_namespace where nspname in (${schemas}) loop
    execute thing.sql;
  end loop;
end $$;`;

function makeSource() {
  psql("postgres", `create database ${source}`);
  const boot = `${prefix}boot`;
  psql("postgres", `create role ${boot} superuser`);
  makeOwner(owner);
  psql("postgres", `create role ${prefix}auth; create role ${prefix}storage`);
  const names = readdirSync(join(root, "supabase/migrations")).filter((n) => n.endsWith(".sql"));
  const files = [
    "scripts/db/supabase-stub.sql",
    ...names.sort().map((n) => `supabase/migrations/${n}`),
    "scripts/restore/seed.sql",
  ];
  // As a role of its own, so all it made can be handed to the owner in one go.
  must("psql", ["-qX", "-v", "ON_ERROR_STOP=1", ...files.flatMap((path) => ["-f", path])], {
    db: source,
    env: { PGOPTIONS: `-c role=${boot}` },
  });
  const versions = names.map((n) => `('${n.split("_")[0]}')`).join(",");
  psql(
    source,
    `create schema supabase_migrations authorization ${boot};
     create table supabase_migrations.schema_migrations (version text primary key);
     alter table supabase_migrations.schema_migrations owner to ${boot};
     insert into supabase_migrations.schema_migrations values ${versions};
     reassign owned by ${boot} to ${owner};
     drop owned by ${boot};
     ${giveAway("'auth'", `${prefix}auth`)}
     ${giveAway("'storage'", `${prefix}storage`)}
     insert into storage.buckets (id, name) values ('login-test', 'login-test');
     insert into storage.objects (bucket_id, name, metadata) values
       ('login-test', 'a/one.jpg', '{"mimetype": "image/jpeg"}'),
       ('job-media', 'a/two.jpg', '{"mimetype": "image/jpeg"}');`,
  );
}

function dropRoles() {
  const names = psql("postgres", `select rolname from pg_roles where rolname like '${prefix}%'`);
  // The login first: the owner gave it its rights.
  const roles = names
    .split("\n")
    .filter(Boolean)
    .sort((a, b) => Number(b === login) - Number(a === login));
  for (const role of roles) psql("postgres", `drop role ${role}`);
}

function dropLogin() {
  if (!exists(login)) return;
  psql(source, `drop owned by ${login}`);
  psql("postgres", `drop role ${login}`);
}

let gcs;
let storage;
let keyStorage;

/** Runs a backup script like its job does, as this user. */
const backup = (args, user, secret) =>
  node(args, {
    ...as(user, secret),
    COPY_PGHOST: superuser.PGHOST,
    COPY_PGPORT: superuser.PGPORT,
    COPY_PGUSER: superuser.PGUSER,
    BACKUP_BUCKET: "b",
    GCS_ENDPOINT: gcs.endpoint,
    GCS_ACCESS_TOKEN: "token",
    SUPABASE_URL: storage.url,
    SUPABASE_SECRET_KEY: "key",
  });

const DATABASE = "scripts/backup/db.mjs";
const FILES = "scripts/backup/files.mjs";

/** What a stored database backup holds: its counts and ledger, and its logins. */
function contentOf(name) {
  const dir = mkdtempSync(join(work, "open-"));
  writeFileSync(join(dir, "a.tar.gz"), gcs.objects.get(name));
  must("tar", ["-xzf", join(dir, "a.tar.gz"), "-C", dir]);
  const { tables, ledger } = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const logins = must("pg_restore", ["--file=-", join(dir, "auth.dump")])
    .split("\n")
    // A new random key in every dump.
    .filter((line) => !/^\\(un)?restrict /.test(line));
  return { tables, ledger, logins, users: readFileSync(join(dir, "auth_users.csv"), "utf8") };
}

const stored = (kind) => [...gcs.objects.keys()].filter((name) => name.startsWith(`${kind}/`));

async function emptyBucket() {
  await gcs?.close();
  gcs = await fakeGcs();
}

/** A Supabase Storage that has every file. */
async function fakeStorage() {
  const server = createServer((_request, response) => response.end("photo"));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((done) => server.close(done)),
  };
}

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/** The hashes of the stored storage keys, one per line. */
const storedHashes = () =>
  run("psql", ["-qAtX", "-c", "select encode(key_hash, 'hex') from platform.backup_storage_key"], {
    db: source,
  }).out.trim();

const BACKED_UP = ["job-media", "receipts", "logos", "invoices"];
const NOT_FOUND = [400, { statusCode: "404", error: "not_found", message: "Object not found" }];

/** Is this `<bucket>/<path>` a file of a backed-up bucket? */
function isBackedUp(file) {
  const [bucket, ...name] = file.split("/");
  const count = `select count(*) from storage.objects
                  where bucket_id = '${bucket}' and name = '${name.join("/")}'`;
  return BACKED_UP.includes(bucket) && psql(source, count) === "1";
}

function keyKind(key) {
  if (!key) return "no key";
  return sha256(key) === storedHashes() ? "right key" : "wrong key";
}

/** What Storage is asked to do, and with which file. */
function askedFor(method, url) {
  const path = decodeURIComponent(new URL(url, "http://fake").pathname);
  const [, action = "read", file = ""] =
    path.match(/^\/storage\/v1\/object\/(?:(list-v2|list|sign)\/|authenticated\/)?(.+)$/) ?? [];
  const isKnown = method === (action === "read" ? "GET" : "POST") && file;
  return { action: isKnown ? action : "other", file };
}

/**
 * Storage as the access rule makes it: with the stored key a file of a backed-up bucket can be
 * read, a list is empty (Storage answers 200) and no link is signed. `lets` opens one thing too
 * many: `no key`, `wrong key`, `list` or `sign`. With `cache` something in front of it keeps what the
 * right key read and gives it to everyone. It keeps what it was asked.
 */
async function fakeKeyStorage() {
  let lets = "nothing";
  let asked = [];
  let cached = new Set();
  const listed = () => (lets === "list" ? [{ name: "two.jpg" }] : []);
  const answers = {
    list: () => ["list", 200, listed()],
    "list-v2": () => ["list", 200, { objects: listed(), folders: [] }],
    sign: (file) => [
      "sign",
      ...(lets === "sign" ? [200, { signedURL: `/object/sign/${file}?token=t` }] : NOT_FOUND),
    ],
    read: (file, key, url) => {
      const kind = keyKind(key);
      const may = (kind === "right key" || kind === lets || cached.has(url)) && isBackedUp(file);
      if (may && lets === "cache") cached.add(url);
      return [kind, ...(may ? [200, "photo"] : NOT_FOUND)];
    },
    other: () => ["other", ...NOT_FOUND],
  };
  const server = createServer((request, response) => {
    request.resume();
    const { action, file } = askedFor(request.method, request.url);
    const [kind, status, body] =
      request.headers.apikey === publishableKey
        ? answers[action](file, request.headers["x-backup-key"], request.url)
        : ["not the publishable key", 401, { message: "Invalid API key" }];
    asked.push(kind);
    response.writeHead(status);
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    start: (wrong) => {
      lets = wrong;
      asked = [];
      cached = new Set();
    },
    asked: () => [...new Set(asked)].sort(),
    close: () => new Promise((done) => server.close(done)),
  };
}

const errorOf = (out) => out.split("\n").find((line) => line.startsWith("::error::backup login: "));

describe("read-only backup login", () => {
  before(async () => {
    mkdirSync(work, { recursive: true });
    storage = await fakeStorage();
    keyStorage = await fakeKeyStorage();
    makeSource();
  });

  beforeEach(async () => {
    dropLogin();
    await emptyBucket();
  });

  after(async () => {
    await gcs?.close();
    await storage?.close();
    await keyStorage?.close();
    psql("postgres", `drop database if exists ${source} with (force)`);
    dropRoles();
    rmSync(work, { recursive: true, force: true });
  });

  it("Given an owner like Supabase's, when `login.mjs` runs, then the login exists with `bypassrls`, `pg_read_all_data` and nothing more, and it passes", async () => {
    const { code, out } = await makeLogin();

    assert.equal(code, 0, out);
    const attributes = psql(
      "postgres",
      `select rolcanlogin, rolbypassrls, rolsuper, rolcreaterole, rolcreatedb, rolreplication, rolconfig
         from pg_roles where rolname = '${login}'`,
    );
    assert.equal(attributes, "t|t|f|f|f|f|{default_transaction_read_only=on}");
    const memberOf = psql(
      "postgres",
      `select roleid::regrole, admin_option from pg_auth_members where member = '${login}'::regrole`,
    );
    assert.equal(memberOf, "pg_read_all_data|f");
  });

  it("Given the login exists, when `login.mjs` runs again with a new password, then the new one works and the old one doesn't", async () => {
    await givenTheLogin();
    assert.ok(opens(password));

    const { code, out } = await makeLogin({ secret: "login-hunter2-second" });

    assert.equal(code, 0, out);
    assert.ok(opens("login-hunter2-second"));
    assert.ok(!opens(password));
  });

  it("Given an owner that may not grant `pg_read_all_data` or `bypassrls`, when `login.mjs` runs, then it fails, names the step and leaves no login behind", async () => {
    makeOwner(`${prefix}no_grant`, { admin: "" });
    makeOwner(`${prefix}no_bypass`, { bypass: "" });

    const noGrant = await makeLogin({ by: `${prefix}no_grant` });
    const leftByNoGrant = exists(login);
    const noBypass = await makeLogin({ by: `${prefix}no_bypass` });
    const leftByNoBypass = exists(login);

    assert.equal(noGrant.code, 1, noGrant.out);
    assert.match(noGrant.out, /^::error::backup login: .*pg_read_all_data/m);
    assert.ok(!leftByNoGrant);
    assert.equal(noBypass.code, 1, noBypass.out);
    assert.match(noBypass.out, /^::error::backup login: .*bypassrls/m);
    assert.ok(!leftByNoBypass);
  });

  it("Given a login that can write to one of our tables, `auth` or `storage`, or has another role, when `login.mjs` checks it, then it fails and names what is too much", async () => {
    psql("postgres", `create role ${prefix}extra`);
    const tooMuch = [
      ["insert on customers.customers", "customers.customers"],
      ["update (name) on customers.customers", "customers.customers"],
      ["truncate on auth.sessions", "auth.sessions"],
      ["delete on storage.objects", "storage.objects"],
      [`${prefix}extra`, `${prefix}extra`],
    ];
    await givenTheLogin();

    for (const [right, name] of tooMuch) {
      psql(source, `grant ${right} to ${login}`);
      const { code, out } = await makeLogin();
      psql(source, `revoke ${right} from ${login}`);

      assert.equal(code, 1, `${right}: ${out}`);
      const error = out.split("\n").find((line) => line.startsWith("::error::backup login: "));
      assert.ok(error?.includes(name), `${right}: ${out}`);
    }
  });

  it("Given a login that may change a sequence, run a `security definer` function in one of our schemas, or that owns a cron job, when `login.mjs` checks it, then it fails and names what is too much", async () => {
    await givenTheLogin();
    const definer = "language sql security definer as 'select 1'";
    const tooMuch = [
      [
        `create sequence customers.numbers; grant update on sequence customers.numbers to ${login}`,
        "drop sequence customers.numbers",
        "change sequence customers.numbers",
      ],
      [
        `create sequence auth.numbers; grant usage on sequence auth.numbers to ${login}`,
        "drop sequence auth.numbers",
        "change sequence auth.numbers",
      ],
      [
        // Postgres lets everyone run a new function.
        `create function customers.power(id int) returns int ${definer}`,
        "drop function customers.power(int)",
        "run customers.power(id integer)",
      ],
      [
        `insert into cron.job (jobid, jobname, schedule, command, username)
           values (4242, 'left', '* * * * *', 'select 1', '${login}')`,
        "delete from cron.job where jobid = 4242",
        "cron job 4242",
      ],
    ];

    for (const [give, take, name] of tooMuch) {
      psql(source, give);
      const { code, out } = await makeLogin();
      psql(source, take);

      assert.equal(code, 1, `${name}: ${out}`);
      const error = out.split("\n").find((line) => line.startsWith("::error::backup login: "));
      assert.ok(error?.includes(name), `${name}: ${out}`);
    }
  });

  it("Given a `security definer` function outside our schemas that everyone may run, when `login.mjs` checks the login, then it passes, and its log names the function and what was checked", async () => {
    psql(
      source,
      `create schema net;
       create function net.send(url text) returns int language sql security definer as 'select 1'`,
    );

    const { code, out } = await makeLogin();
    psql(source, "drop schema net cascade");

    assert.equal(code, 0, out);
    assert.match(out, /^backup login: notice: .*net\.send\(url text\)/m);
    const ready = out.split("\n").find((line) => line.includes("is ready"));
    assert.match(ready, /tables and sequences in our schemas, public, .*auth and storage/);
    assert.match(ready, /security definer functions in our schemas/);
    assert.match(ready, /cron jobs/);
    assert.doesNotMatch(ready, /write nothing/);
  });

  it("Given the pooler does not know the new password yet, when `login.mjs` logs in, then it tries again up to the limit, then fails", async () => {
    const late = await makeLogin({ refuse: 2 });
    const never = await makeLogin({ refuse: 1000 });

    assert.equal(late.code, 0, late.out);
    assert.ok(late.tries > 2);
    assert.equal(never.code, 1, never.out);
    assert.equal(never.tries, 3);
    assert.match(never.out, /^::error::backup login: /m);
  });

  it("Given any run, when its log and the statements it sends are read, then they hold no password", async () => {
    const first = await makeLogin();
    const again = await makeLogin({ secret: "login-hunter2-second" });
    const refused = await makeLogin({ refuse: 1000 });

    assert.deepEqual([first.code, again.code, refused.code], [0, 0, 1], first.out);
    for (const { out, sent } of [first, again, refused]) {
      // The statements were really caught: Postgres got the hash.
      assert.match(sent, /LOG: {2}statement: [\s\S]*SCRAM-SHA-256\$/);
      assert.doesNotMatch(out, /hunter2/);
      assert.doesNotMatch(sent, /hunter2/);
    }
  });

  it("Given the read-only login, when the daily backup runs, then it is stored, and its row counts, ledger and logins equal those of the owner's backup", async () => {
    await givenTheLogin();
    // The month has its copy, so no second one is made.
    gcs.objects.set(`monthly/${month}.tar.gz`, Buffer.from("made before"));

    const { code, out } = await backup([DATABASE, "daily"], login, password);
    const byOwner = await backup([DATABASE, "frequent"], owner, ownerPassword);

    assert.equal(code, 0, out);
    assert.equal(byOwner.code, 0, byOwner.out);
    assert.equal(stored("daily").length, 1);
    const content = contentOf(stored("daily")[0]);
    assert.ok(content.tables["customers.customers"] > 0);
    assert.ok(content.users.includes("+15550018300"));
    assert.deepEqual(content, contentOf(stored("frequent")[0]));
  });

  it("Given the read-only login, when it lists the files in Storage, then it gets the same list as the owner", async () => {
    await givenTheLogin();

    const { code, out } = await backup([FILES], login, password);
    const files = stored("files");
    await emptyBucket();
    const byOwner = await backup([FILES], owner, ownerPassword);

    assert.equal(code, 0, out);
    assert.equal(byOwner.code, 0, byOwner.out);
    assert.equal(files.length, 2);
    assert.deepEqual(files.sort(), stored("files").sort());
  });

  it("Given a login without `bypassrls`, when a database or files backup runs, then it fails and stores nothing, never an empty backup", async () => {
    psql("postgres", `create role ${prefix}no_rls login password '${password}'`);
    psql("postgres", `grant pg_read_all_data to ${prefix}no_rls`);

    const database = await backup([DATABASE, "frequent"], `${prefix}no_rls`, password);
    const files = await backup([FILES], `${prefix}no_rls`, password);

    assert.equal(database.code, 1, database.out);
    assert.equal(files.code, 1, `the files backup passed: ${files.out}`);
    assert.match(files.out, /::error::backup files: could not read the file list/);
    assert.deepEqual([...gcs.objects.keys()], []);
  });

  it("Given the read-only login, even with its read-only setting turned off, when it writes to our tables, `auth` or `storage`, makes a table or takes another role, then Postgres refuses", async () => {
    await givenTheLogin();
    const refused = [
      "insert into customers.customers (business_id, name) values (gen_random_uuid(), 'x')",
      "update ledger.entries set cents = 0",
      "truncate audit.log",
      "update auth.users set phone = null",
      "delete from storage.objects",
      "create table public.mine (id int)",
      "create table customers.mine (id int)",
      "create schema mine",
      "set role service_role",
      `set role ${owner}`,
    ];

    const answers = refused.map((sql) =>
      run(
        "psql",
        [
          "-qAtX",
          "-v",
          "ON_ERROR_STOP=1",
          "-c",
          "set default_transaction_read_only = off",
          "-c",
          sql,
        ],
        { env: as(login, password) },
      ),
    );

    for (const [i, { code, out }] of answers.entries()) {
      assert.notEqual(code, 0, refused[i]);
      assert.match(out, DENIED, refused[i]);
    }
    // And no other table, now or in a later migration.
    const writable = psql(
      source,
      `select c.oid::regclass from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p', 'v') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
          and (has_table_privilege('${login}', c.oid, 'insert, update, delete, truncate')
            or has_any_column_privilege('${login}', c.oid, 'insert, update'))`,
    );
    assert.equal(writable, "");
  });

  it("Given every migration, when the read-only login's rights are read, then it can run no `security definer` function of ours", async () => {
    await givenTheLogin();
    const definers = `from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef and n.nspname !~ '^pg_'
        and n.nspname not in ('auth', 'cron', 'extensions', 'storage', 'information_schema')`;

    const all = Number(psql(source, `select count(*) ${definers}`));
    const allowed = psql(
      source,
      `select p.oid::regprocedure ${definers} and has_function_privilege('${login}', p.oid, 'execute')`,
    );

    assert.ok(all > 10);
    assert.equal(allowed, "");
  });

  it("Given an owner like Supabase's, when `backup-login` runs, then the hash of the key is stored, and a second run with a new key replaces it", async () => {
    const first = await makeLogin();
    const afterFirst = storedHashes();
    const second = await makeLogin({ key: "storage-hunter2-second" });
    const afterSecond = storedHashes();

    assert.equal(first.code, 0, first.out);
    assert.equal(afterFirst, sha256(storageKey));
    assert.equal(second.code, 0, second.out);
    assert.equal(afterSecond, sha256("storage-hunter2-second"));
  });

  it("Given Storage lets the key read one file and refuses the rest, when `backup-login` checks it, then it passes", async () => {
    const { code, out, asked } = await makeLogin();

    assert.equal(code, 0, out);
    assert.deepEqual(asked, ["list", "no key", "right key", "sign", "wrong key"]);
  });

  it("Given Storage answers the same read without a key or with a wrong one, lists files or makes a signed link, when `backup-login` checks it, then it fails and names what is too much", async () => {
    const tooMuch = [
      ["no key", /without (a|the) key/],
      ["wrong key", /wrong key/],
      ["list", /\blist/],
      ["sign", /signed link/],
    ];

    for (const [lets, name] of tooMuch) {
      const { code, out } = await makeLogin({ lets });

      assert.equal(code, 1, `${lets}: ${out}`);
      assert.match(errorOf(out) ?? "", name, `${lets}: ${out}`);
    }
  });

  it("Given a cache that keeps the answer to the right key for everyone, when `backup-login` checks the key, then it fails: the same url also opens without a key", async () => {
    const { code, out } = await makeLogin({ lets: "cache" });

    assert.equal(code, 1, out);
    assert.match(errorOf(out) ?? "", /without a key/);
  });

  it('Given no storage key, no publishable key or no Supabase url, when `backup-login` runs, then the login is made and "is ready", and only then it fails and names what to set', async () => {
    for (const unset of ["BACKUP_STORAGE_KEY", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_URL"]) {
      dropLogin();
      const { code, out, asked } = await makeLogin({ unset });

      assert.equal(code, 1, `${unset}: ${out}`);
      assert.ok(opens(password), `${unset}: no login`);
      assert.match(out, /is ready[\s\S]*::error::backup login: /, unset);
      assert.ok(errorOf(out).includes(unset), `${unset}: ${out}`);
      assert.deepEqual(asked, []);
    }
  });

  it("Given no file in Storage, when `backup-login` checks the key, then it fails and says there is nothing to try it on", async () => {
    psql(source, "create table public.kept as table storage.objects; delete from storage.objects");

    const { code, out } = await makeLogin();
    psql(source, "insert into storage.objects select * from public.kept; drop table public.kept");

    assert.equal(code, 1, out);
    assert.match(errorOf(out) ?? "", /no file .*to try/);
  });

  it("Given any run, when its log and the statements it sends are read, then they hold no key", async () => {
    const passed = await makeLogin();
    const failed = await makeLogin({ key: "storage-hunter2-second", lets: "list" });

    assert.deepEqual([passed.code, failed.code], [0, 1], `${passed.out}${failed.out}`);
    for (const [{ out, sent }, key] of [
      [passed, storageKey],
      [failed, "storage-hunter2-second"],
    ]) {
      // The statements were really caught: Postgres got the hash.
      assert.ok(sent.includes(sha256(key)), "the hash was not sent");
      assert.ok(!out.includes(key), "the log holds the key");
      assert.ok(!sent.includes(key), "a statement holds the key");
    }
  });
});
