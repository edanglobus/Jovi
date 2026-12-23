// Makes the read-only login the backup jobs use, then logs in as it and checks it: it may read all
// that a backup reads and has no right to write (what is checked: SCHEMAS and tooMuch). It also stores the hash
// of the file backup's own key and tries that key on Storage: it may read a file and nothing else (B419).
// Run by hand as the job `backup-login`; safe to run again (it then sets the password and key it is given).
// PG*: the owner. BACKUP_PGUSER (`<role>.<ref>`, as Supabase's pooler wants it) and
// BACKUP_PGPASSWORD: the login. BACKUP_STORAGE_KEY: the file backup's key; SUPABASE_URL and
// SUPABASE_PUBLISHABLE_KEY: to try it. Logs hold names and Postgres errors only.
// Spec: agent-os/specs/2026-12-22-2102-backup-read-only-login,
// agent-os/specs/2026-12-23-0006-backup-files-read-only
import { spawnSync } from "node:child_process";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { backupKeyHeaders, listFiles, urlPath } from "./files.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const log = (line) => process.stdout.write(`${line}\n`);

/**
 * The hash Postgres keeps of a password. We send this, not the password: Supabase logs every
 * `alter role`. Only for generated passwords in plain ASCII, so without SASLprep.
 */
function scramHash(password) {
  const iterations = 4096;
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  const hmac = (text) => createHmac("sha256", salted).update(text).digest();
  const stored = createHash("sha256").update(hmac("Client Key")).digest("base64");
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${stored}:${hmac("Server Key").toString("base64")}`;
}

// Each \echo names the step, so a failure can say which one it was. One transaction: a refused step
// leaves nothing behind.
const makeRole = (hash) => `
begin;
\\echo make the role
select not exists (select from pg_roles where rolname = :'role') as missing \\gset
\\if :missing
create role :"role";
\\endif
\\echo give it bypassrls
alter role :"role" bypassrls;
\\echo grant it pg_read_all_data
grant pg_read_all_data to :"role";
\\echo set its password and read-only setting
alter role :"role" login password '${hash}';
alter role :"role" set default_transaction_read_only = on;
\\echo commit
commit;`;

// Only the hash: the database, its logs and its backups never hold the key.
const storeKey = (key) => `
insert into platform.backup_storage_key (key_hash)
values (decode('${createHash("sha256").update(key).digest("hex")}', 'hex'))
on conflict (only_row) do update set key_hash = excluded.key_hash, set_at = now();`;

// Next to our own. Not every schema: extensions like pg_net may let everyone write to their tables.
const SCHEMAS = ["public", "supabase_migrations", "auth", "storage"];

// `security definer` functions this login may run: they work with the rights of their owner.
const DEFINERS = `
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where p.prosecdef and has_schema_privilege(n.oid, 'usage')
   and has_function_privilege(p.oid, 'execute')`;
const FUNCTION_NAME =
  "n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'";

/** Those outside our schemas. Supabase ships some that we can't take away, so they don't fail. */
const otherDefiners = (ours) => `
select ${FUNCTION_NAME} ${DEFINERS} and n.nspname not in (${ours}) order by 1`;

/** Names of what this login has and a backup does not need, one per line. */
const tooMuch = (ours, schemas) => `
select to_regclass('cron.job') is not null as has_cron \\gset
\\if :has_cron
select 'cron job ' || jobid from cron.job where username = current_user order by jobid;
\\endif
select 'role ' || rolname from pg_roles
 where rolname not in (current_user, 'pg_read_all_data') and pg_has_role(oid, 'member')
union all
select 'role pg_read_all_data with admin option' from pg_auth_members
 where member = (select oid from pg_roles where rolname = current_user) and admin_option
union all
select 'attribute ' || name from pg_roles,
       lateral (values ('superuser', rolsuper), ('createrole', rolcreaterole),
                       ('createdb', rolcreatedb), ('replication', rolreplication)) a (name, has)
 where rolname = current_user and has
union all
select 'create in the database' where has_database_privilege(current_database(), 'create')
union all
select 'create in ' || nspname from pg_namespace
 where nspname in (${schemas}) and has_schema_privilege(oid, 'create')
union all
select 'write to ' || n.nspname || '.' || c.relname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in (${schemas}) and c.relkind in ('r', 'p', 'v', 'm', 'f')
   and (has_table_privilege(c.oid, 'insert, update, delete, truncate, trigger')
     or has_any_column_privilege(c.oid, 'insert, update'))
union all
select 'change sequence ' || n.nspname || '.' || c.relname
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in (${schemas})
   and case when c.relkind = 'S' then has_sequence_privilege(c.oid, 'usage, update') end
union all
select 'run ' || ${FUNCTION_NAME} ${DEFINERS} and n.nspname in (${ours})
 order by 1`;

/**
 * Runs psql with SQL on stdin. Of its error text only what Postgres says about a statement is kept:
 * the rest may name the host.
 */
function psql(env, sql, args = []) {
  const { status, stdout, stderr } = spawnSync(
    "psql",
    ["-qAtX", "-v", "ON_ERROR_STOP=1", ...args],
    { env, input: sql, encoding: "utf8" },
  );
  const error = stderr?.match(/^(?:psql:<stdin>:\d+: )?ERROR: +(.*)$/m)?.[1];
  return {
    ok: status === 0,
    lines: (stdout ?? "").split("\n").filter(Boolean),
    why: error ? ` (${error})` : "",
  };
}

const roleOf = (user) => user?.split(".")[0];

async function logIn(env, tries, seconds) {
  for (let left = tries; left > 0; left--) {
    if (psql(env, "select 1;").ok) return;
    if (left > 1) await sleep(seconds * 1000);
  }
  throw new Error(`could not log in as ${roleOf(env.PGUSER)} (${tries} tries)`);
}

function checkRights(env) {
  const answer = spawnSync("node", ["scripts/restore-check.mjs", "schemas"], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  const ours = answer.stdout?.split("\n").filter(Boolean) ?? [];
  if (answer.status !== 0 || !ours.length) throw new Error("could not list our schemas");
  const quoted = (names) => names.map((name) => `'${name.replaceAll("'", "''")}'`).join(", ");
  const rights = psql(env, tooMuch(quoted(ours), quoted([...ours, ...SCHEMAS])));
  if (!rights.ok) throw new Error(`could not read its rights${rights.why}`);
  if (rights.lines.length) throw new Error(`it may do too much: ${rights.lines.join(", ")}`);
  const others = psql(env, otherDefiners(quoted(ours)));
  if (!others.ok) throw new Error(`could not list the functions it may run${others.why}`);
  if (others.lines.length) {
    log(
      `backup login: notice: it may run ${others.lines.length} security definer functions outside our schemas: ${others.lines.join(", ")}`,
    );
  }
}

/** One whole backup, thrown away. Returns the files in Storage. */
async function checkReads(env) {
  const files = await listFiles(env);
  const work = mkdtempSync(join(tmpdir(), "jovi-login-"));
  try {
    const { status } = spawnSync("bash", ["scripts/restore/dump.sh", join(work, "dump")], {
      cwd: root,
      env,
      stdio: ["ignore", "inherit", "inherit"],
    });
    if (status !== 0) throw new Error("a full dump failed");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return files;
}

/** What Storage answers: its status and its body, as JSON where it is that. */
async function askStorage(url, headers, body) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { ...headers, "content-type": "application/json" } : headers,
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  }).catch(() => undefined);
  const text = await response?.text().catch(() => undefined);
  if (text === undefined) throw new Error("Storage did not answer the check of the storage key");
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    // A file, not JSON.
  }
  return { ok: response.ok, status: response.status, json };
}

/** Storage says "not found" for what the rule hides, often as a 400 with the real code inside. */
const isRefused = ({ ok, status, json }) =>
  !ok && [403, 404].includes(status === 400 ? Number(json?.statusCode) : status);

/**
 * Tries the file backup's key on one real file: the key opens it, and nothing more is open.
 * An answer that is neither open nor refused (a fault, a limit) proves nothing, so it fails too.
 */
async function checkStorageKey({ url, publishableKey, key }, file) {
  if (!file) throw new Error("there is no file in Storage to try the storage key on");
  const storage = `${url}/storage/v1/object`;
  const right = backupKeyHeaders(publishableKey, key);
  const readUrl = `${storage}/${urlPath(file)}`;
  const folder = file.path.split("/").slice(0, -1).join("/");

  // The right key first, and the same url each time (files.mjs adds a random value): were a cache to
  // keep that answer for others, the next two reads show it.
  const read = await askStorage(readUrl, right);
  if (!read.ok)
    throw new Error(`Storage refused to read a file with the storage key (${read.status})`);

  const tries = [
    {
      name: "read a file without a key",
      answer: await askStorage(readUrl, { apikey: publishableKey }),
      isOpen: ({ ok }) => ok,
    },
    {
      name: "read a file with a wrong key",
      answer: await askStorage(
        readUrl,
        backupKeyHeaders(publishableKey, randomBytes(36).toString("base64url")),
      ),
      isOpen: ({ ok }) => ok,
    },
    {
      name: "list files",
      answer: await askStorage(`${storage}/list/${encodeURIComponent(file.bucket)}`, right, {
        prefix: folder,
        limit: 1,
      }),
      // A refused list is a 200 with nothing in it.
      isOpen: ({ ok, json }) => ok && !(Array.isArray(json) && json.length === 0),
      isClosed: ({ ok }) => ok,
    },
    {
      name: "make a signed link",
      answer: await askStorage(`${storage}/sign/${urlPath(file)}`, right, { expiresIn: 60 }),
      isOpen: ({ ok }) => ok,
    },
  ];
  const open = tries.filter(({ answer, isOpen }) => isOpen(answer));
  if (open.length) {
    throw new Error(`Storage allows too much: ${open.map(({ name }) => name).join(", ")}`);
  }
  const unclear = tries.find(({ answer, isClosed }) => !isRefused(answer) && !isClosed?.(answer));
  if (unclear) {
    throw new Error(`could not check "${unclear.name}": Storage answered ${unclear.answer.status}`);
  }
}

async function main() {
  const { BACKUP_PGUSER, BACKUP_PGPASSWORD, BACKUP_STORAGE_KEY, DATABASE_URL, ...rest } =
    process.env;
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = rest;
  const owner = { PGCONNECT_TIMEOUT: "15", ...rest };
  const role = roleOf(BACKUP_PGUSER);
  if (!role || !BACKUP_PGPASSWORD) throw new Error("set BACKUP_PGUSER and BACKUP_PGPASSWORD");
  if (role === roleOf(owner.PGUSER)) throw new Error("BACKUP_PGUSER must not be the owner");
  if (!/^[\x21-\x7e]+$/.test(BACKUP_PGPASSWORD)) throw new Error("the password must be ASCII");

  const made = psql(owner, makeRole(scramHash(BACKUP_PGPASSWORD)), ["-v", `role=${role}`]);
  if (!made.ok) throw new Error(`${made.lines.at(-1) ?? "log in as the owner"} failed${made.why}`);

  // Before the checks: after a new key the file backups fail until its hash is here.
  if (BACKUP_STORAGE_KEY) {
    const stored = psql(owner, storeKey(BACKUP_STORAGE_KEY));
    if (!stored.ok) throw new Error(`store the hash of the storage key failed${stored.why}`);
  }

  const login = { ...owner, PGUSER: BACKUP_PGUSER, PGPASSWORD: BACKUP_PGPASSWORD };
  // The pooler may know only the old password for a while. Few and slow tries: too many wrong ones
  // may make it block us.
  await logIn(login, Number(process.env.WAIT_TRIES ?? 5), Number(process.env.WAIT_SECONDS ?? 30));
  checkRights(login);
  const files = await checkReads(login);
  log(
    `backup login: ${role} is ready. It listed the files and made one full dump. Checked: ` +
      "no other role and no admin attribute; " +
      `no right to create in or write to tables and sequences in our schemas, ${SCHEMAS.slice(0, -1).join(", ")} and ${SCHEMAS.at(-1)}; ` +
      "no right to run security definer functions in our schemas; no cron jobs of its own. " +
      "Not checked: writes in other schemas",
  );
  // Only now: the login does not need these.
  if (!BACKUP_STORAGE_KEY || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error(
      "to check the storage key, set BACKUP_STORAGE_KEY, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY",
    );
  }
  await checkStorageKey(
    { url: SUPABASE_URL, publishableKey: SUPABASE_PUBLISHABLE_KEY, key: BACKUP_STORAGE_KEY },
    files[0],
  );
  log(
    "backup login: the storage key is ready. It read one file. Refused: the same read without a key " +
      "and with a wrong one, a list of files and a signed link",
  );
}

try {
  await main();
} catch (error) {
  log(`::error::backup login: ${error.message}`);
  process.exit(1);
}
