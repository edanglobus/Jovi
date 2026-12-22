// Makes the read-only login the backup jobs use, then logs in as it and checks it: it may read all
// that a backup reads and has no right to write (what is checked: SCHEMAS and tooMuch). Run by hand as the job `backup-login`; safe to run again
// (it then sets the password it is given).
// PG*: the owner. BACKUP_PGUSER (`<role>.<ref>`, as Supabase's pooler wants it) and
// BACKUP_PGPASSWORD: the login. Logs hold names and Postgres errors only.
// Spec: agent-os/specs/2026-12-22-2102-backup-read-only-login
import { spawnSync } from "node:child_process";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { listFiles } from "./files.mjs";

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

/** One whole backup, thrown away. */
async function checkReads(env) {
  await listFiles(env);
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
}

async function main() {
  const { BACKUP_PGUSER, BACKUP_PGPASSWORD, DATABASE_URL, ...rest } = process.env;
  const owner = { PGCONNECT_TIMEOUT: "15", ...rest };
  const role = roleOf(BACKUP_PGUSER);
  if (!role || !BACKUP_PGPASSWORD) throw new Error("set BACKUP_PGUSER and BACKUP_PGPASSWORD");
  if (role === roleOf(owner.PGUSER)) throw new Error("BACKUP_PGUSER must not be the owner");
  if (!/^[\x21-\x7e]+$/.test(BACKUP_PGPASSWORD)) throw new Error("the password must be ASCII");

  const made = psql(owner, makeRole(scramHash(BACKUP_PGPASSWORD)), ["-v", `role=${role}`]);
  if (!made.ok) throw new Error(`${made.lines.at(-1) ?? "log in as the owner"} failed${made.why}`);

  const login = { ...owner, PGUSER: BACKUP_PGUSER, PGPASSWORD: BACKUP_PGPASSWORD };
  // The pooler may know only the old password for a while. Few and slow tries: too many wrong ones
  // may make it block us.
  await logIn(login, Number(process.env.WAIT_TRIES ?? 5), Number(process.env.WAIT_SECONDS ?? 30));
  checkRights(login);
  await checkReads(login);
  log(
    `backup login: ${role} is ready. It listed the files and made one full dump. Checked: ` +
      "no other role and no admin attribute; " +
      `no right to create in or write to tables and sequences in our schemas, ${SCHEMAS.slice(0, -1).join(", ")} and ${SCHEMAS.at(-1)}; ` +
      "no right to run security definer functions in our schemas; no cron jobs of its own. " +
      "Not checked: writes in other schemas",
  );
}

try {
  await main();
} catch (error) {
  log(`::error::backup login: ${error.message}`);
  process.exit(1);
}
