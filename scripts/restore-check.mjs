// Monthly restore test (restore-test.yml): compares a restored database to the manifest taken
// from its source. Prints "ok" or "fail" and the check's name, with names and numbers only:
// a row value, url or password never reaches the log.
// Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-18-2231-re-erase-after-restore,
// agent-os/specs/2026-12-22-1601-restore-reerase-people,
// agent-os/specs/2026-12-22-1806-restore-closed-businesses,
// agent-os/specs/2026-12-22-2105-restore-login-wiped
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { missingMigrations, pgEnv } from "./db-smoke.mjs";

const PSQL_ARGS = ["-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1"];

// Schemas Supabase makes. Every other schema is ours and gets backed up (B182), so a new schema is
// never missed, whatever version of the migrations this code sits next to. One Supabase adds later
// that the backup may not read fails the dump loudly: add it here.
const SUPABASE_SCHEMAS = [
  "_analytics",
  "_realtime",
  "_supavisor",
  "auth",
  "cron",
  "extensions",
  "graphql",
  "graphql_public",
  "information_schema",
  "net",
  "pgbouncer",
  "pgmq",
  "pgsodium",
  "pgsodium_masks",
  "public",
  "realtime",
  "storage",
  "supabase_functions",
  "supabase_migrations",
  "vault",
];

/** psql settings from a url: the url and password go in env, never in argv. */
export function psqlSettings(databaseUrl) {
  return { args: [...PSQL_ARGS], env: pgEnv(databaseUrl) };
}

/** JSON with keys in a fixed order, so two equal manifests give the same text. */
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Throws when the source changed while it was dumped (manifest before vs after). */
export function assertSameSource(before, after) {
  const parts = ["migrations", "tables", "ledger"].filter(
    (part) => stable(before?.[part]) !== stable(after?.[part]),
  );
  if (parts.length) throw new Error(`source changed, run again (${parts.join(", ")})`);
}

function checkMigrations(manifest, copy, files) {
  const restored = new Set(copy.migrations);
  const expected = new Set(manifest.migrations);
  const problems = [];
  const notRestored = files ? missingMigrations(files, copy.migrations) : [];
  if (notRestored.length)
    problems.push(`migration files not in history: ${notRestored.join(", ")}`);
  const missing = manifest.migrations.filter((version) => !restored.has(version));
  if (missing.length) problems.push(`missing from the copy: ${missing.join(", ")}`);
  const extra = copy.migrations.filter((version) => !expected.has(version));
  if (extra.length) problems.push(`not in the manifest: ${extra.join(", ")}`);
  return problems;
}

// Re-erase after restore adds rows from newer lists and writes their audit rows, and ending an open
// job of an erased customer (B742) adds its event, month and board signal. So these may hold more in
// the copy than in the manifest.
const MAY_GROW = new Set([
  "platform.erased_customers",
  "identity.erased_members",
  "identity.deleted_accounts",
  "identity.closed_businesses",
  "audit.log",
  "jobs.job_events",
  "analytics.monthly_stats",
  "jobs.board_changes",
]);
// A replay of a member erase or account delete (B357) deletes these rows, so they may hold fewer,
// but only when the replay erased a member or account (its count above 0). A customer erase or a
// close deletes no counted row (B398): any other drop is lost data.
const MAY_SHRINK = new Set([
  "identity.user_logins",
  "identity.email_codes",
  "identity.member_notes",
  "identity.time_off",
  "jobs.saved_filters",
  "jobs.picked_places",
  "messaging.settings",
  "messaging.quiet_hours",
  "messaging.push_tokens",
]);

function checkRowCounts(manifest, copy, reErased) {
  const names = [...new Set([...Object.keys(manifest.tables), ...Object.keys(copy.tables)])].sort();
  return names.flatMap((name) => {
    const want = manifest.tables[name];
    const got = copy.tables[name];
    if (got === undefined) return [`${name} missing in the restored copy`];
    if (want === undefined) return [`${name} not in the manifest`];
    const fine =
      want === got ||
      (MAY_GROW.has(name) && got > want) ||
      (MAY_SHRINK.has(name) && reErased > 0 && got < want);
    return fine ? [] : [`${name} manifest ${want}, restored ${got}`];
  });
}

function checkLedger(manifest, copy) {
  const zero = { count: 0, cents: 0 };
  const ids = [...new Set([...Object.keys(manifest.ledger), ...Object.keys(copy.ledger)])].sort();
  return ids.flatMap((id) => {
    const want = manifest.ledger[id] ?? zero;
    const got = copy.ledger[id] ?? zero;
    return want.count === got.count && want.cents === got.cents
      ? []
      : [
          `business ${id} manifest ${want.count} entries ${want.cents} cents, restored ${got.count} entries ${got.cents} cents`,
        ];
  });
}

function checkSettlements(copy) {
  return (copy.settlements ?? []).flatMap((s) =>
    s.amount_cents === s.entries_cents && s.entry_count === s.entries_count
      ? []
      : [
          `settlement ${s.id} says ${s.entry_count} entries ${s.amount_cents} cents, its entries are ${s.entries_count} entries ${s.entries_cents} cents`,
        ],
  );
}

/** Listed customers, member erases and accounts that still hold personal data, listed customers with an open job, and listed businesses still open: ids and counts only, never a value. */
function checkErased(copy) {
  const customers = (copy.erased ?? [])
    .filter((c) => c.personal_columns > 0 || c.unclean_jobs > 0 || c.open_jobs > 0)
    .map(
      (c) =>
        `customer ${c.customer_id} of business ${c.business_id} has ${c.personal_columns} personal columns, ${c.unclean_jobs} jobs with details and ${c.open_jobs} open jobs`,
    );
  const members = (copy.erased_members ?? []).flatMap((m) => {
    const who = `member ${m.user_id} of business ${m.business_id}`;
    return [
      ...(m.live_memberships > 0
        ? [`${who} has ${m.live_memberships} live memberships from before the erase`]
        : []),
      ...(m.personal_columns > 0 || m.logins > 0
        ? [
            `${who} has ${m.personal_columns} personal columns and ${m.logins} logins, but the erase wiped the login`,
          ]
        : []),
    ];
  });
  const accounts = (copy.deleted_accounts ?? [])
    .filter((a) => a.personal_columns > 0 || a.logins > 0 || a.live_memberships > 0)
    .map(
      (a) =>
        `account ${a.user_id} has ${a.personal_columns} personal columns, ${a.logins} logins and ${a.live_memberships} live memberships`,
    );
  const businesses = (copy.closed_businesses ?? [])
    .filter((b) => b.still_open)
    .map((b) => `business ${b.business_id} is still open`);
  return [...customers, ...members, ...accounts, ...businesses];
}

/** The ok line of the erased check: how many of each list, zeros included. */
function erasedCounts(copy) {
  const n = (list) => (list ?? []).length;
  return `erased: ${n(copy.erased)} customers, ${n(copy.erased_members)} members, ${n(copy.deleted_accounts)} accounts, ${n(copy.closed_businesses)} businesses`;
}

/** Keeps the first line of an error and blanks out urls, quoted text and key values. */
function safeMessage(error, secrets) {
  const first = String(error instanceof Error ? error.message : "error").split("\n")[0];
  const hidden = secrets.reduce((out, value) => out.split(value).join("***"), first);
  return hidden
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, "***")
    .replace(/=\([^)]*\)/g, "=(***)")
    .replace(/"[^"]*"|'[^']*'/g, "***");
}

/**
 * Values to blank out of any message: the url, its password and PGPASSWORD. Real values are long;
 * a short one (filtered after collecting) would blank out ordinary words.
 */
function secretsOf(env) {
  const url = env.DATABASE_URL;
  // Not a url: no password to take out of it, the whole value is still hidden.
  const password = url && URL.canParse(url) ? pgEnv(url).PGPASSWORD : undefined;
  return [url, env.PGPASSWORD, password].filter((value) => value?.length >= 8);
}

/** Reads the source and writes its manifest. Returns the exit code; a failure is one safe line. */
export async function writeManifest({ read, write, log, env = {} }) {
  let manifest;
  try {
    manifest = await read();
  } catch (error) {
    log(`::error::manifest: ${safeMessage(error, secretsOf(env))}`);
    return 1;
  }
  write(`${JSON.stringify(manifest, null, 2)}\n`);
  return 0;
}

/**
 * How many members and accounts `erased.sh apply` replayed, from the `re_erase_count`
 * file it writes next to the manifest. Customers and businesses don't count (B398). No file or another form: 0, so
 * no table may hold fewer rows.
 */
export function reErasedNextTo(manifestPath) {
  const path = join(dirname(manifestPath), "re_erase_count");
  if (!existsSync(path)) return 0;
  const counts = /^customers=\d+ members=(\d+) accounts=(\d+) businesses=\d+$/.exec(
    readFileSync(path, "utf8").trim(),
  );
  return counts ? counts.slice(1).reduce((sum, n) => sum + Number(n), 0) : 0;
}

/**
 * Checks a restored copy (from `read`) against the manifest. Returns the exit code.
 * `files` are the migration file names, or null for a stored backup (it may be older than the
 * code; its own manifest says what it must hold); `env` only feeds the secrets to hide. `reErased`
 * is how many members and accounts the restore replayed (0 when unknown).
 */
export async function runCheck({ manifest, files, read, log, env = {}, reErased = 0 }) {
  const secrets = secretsOf(env);
  const fails = [];
  const say = (name, problems) => {
    const line = problems.length ? `fail ${name}: ${problems.join("; ")}` : `ok ${name}`;
    if (problems.length) fails.push(line);
    log(line);
  };

  let copy;
  try {
    copy = await read();
  } catch (error) {
    say("read", [safeMessage(error, secrets)]);
  }
  if (copy) {
    say("migrations", checkMigrations(manifest, copy, files));
    say("row counts", checkRowCounts(manifest, copy, reErased));
    say("ledger sums", checkLedger(manifest, copy));
    say("settlements", checkSettlements(copy));
    const erased = checkErased(copy);
    say(erased.length ? "erased" : erasedCounts(copy), erased);
  }
  if (!fails.length) return 0;
  log(`::error::${fails[0]}`);
  return 1;
}

/**
 * Runs one query on the database the env points at; one row per line. With `snapshot` (dump.sh
 * holds it open) the query sees the database as it was at that moment.
 */
function psqlRunner(settings, snapshot) {
  const run = promisify(execFile);
  if (snapshot && !/^[0-9A-F-]+$/.test(snapshot)) throw new Error("bad snapshot id");
  const at = (query) =>
    snapshot
      ? [
          "begin isolation level repeatable read read only",
          `set transaction snapshot '${snapshot}'`,
          query,
          "commit",
        ]
      : [query];
  return async (query) => {
    const { stdout } = await run(
      "psql",
      [...settings.args, ...at(query).flatMap((q) => ["-c", q])],
      {
        env: { ...process.env, ...settings.env },
        maxBuffer: 64 * 1024 * 1024,
      },
    ).catch((error) => {
      throw new Error(
        String(error.stderr || "psql failed")
          .trim()
          .split("\n")[0],
      );
    });
    return stdout.split("\n").filter(Boolean);
  };
}

const quoteName = (name) => `"${name.replaceAll('"', '""')}"`;

/** Names of the schemas that are ours, read from the database itself. */
async function ourSchemas(sql) {
  const skip = SUPABASE_SCHEMAS.map((name) => `'${name}'`).join(", ");
  return sql(
    `select nspname from pg_namespace where nspname !~ '^pg_' and nspname not in (${skip}) order by 1`,
  );
}

/** Reads what the checks compare. With `settlements`, also each settlement vs its entries. */
export async function readDatabase(sql, { settlements = false } = {}) {
  const json = async (query) => JSON.parse((await sql(query)).join("\n"));
  const migrations = await sql(
    "select version from supabase_migrations.schema_migrations order by 1",
  );
  const schemas = (await ourSchemas(sql)).map((s) => `'${s.replaceAll("'", "''")}'`).join(", ");
  const names = schemas
    ? await sql(
        `select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and not c.relispartition and n.nspname in (${schemas}) order by 1`,
      )
    : [];
  const tables = {};
  if (names.length) {
    const counts = names.map((name) => {
      const [schema, table] = name.split(".");
      return `select '${name.replaceAll("'", "''")}' as name, count(*) as n from ${quoteName(schema)}.${quoteName(table)}`;
    });
    const rows = await json(
      `select coalesce(json_object_agg(name, n), '{}') from (${counts.join(" union all ")}) t`,
    );
    Object.assign(tables, rows);
  }
  const ledger = await json(
    "select coalesce(json_object_agg(business_id, json_build_object('count', n, 'cents', s)), '{}') from (select business_id, count(*) as n, coalesce(sum(cents), 0) as s from ledger.entries group by business_id) t",
  );
  const result = { migrations, tables, ledger };
  if (settlements) {
    result.settlements = await json(
      "select coalesce(json_agg(t order by t.id), '[]') from (select s.id, s.amount_cents, s.entry_count, coalesce(sum(e.cents), 0) as entries_cents, count(e.id) as entries_count from ledger.settlements s left join ledger.settlement_entries se on se.settlement_id = s.id left join ledger.entries e on e.id = se.entry_id group by s.id, s.amount_cents, s.entry_count) t",
    );
    // Counts only: a value never leaves the database.
    result.erased = await json(
      "select coalesce(json_agg(t order by t.customer_id), '[]') from (select l.business_id, l.customer_id, coalesce((select num_nonnulls(c.phone, c.name, c.email, c.last_address, to_jsonb(c) ->> 'company', nullif(to_jsonb(c) ->> 'properties', '[]')) from customers.customers c where c.id = l.customer_id and c.business_id = l.business_id), 0) as personal_columns, (select count(*) from jobs.jobs j where j.business_id = l.business_id and j.customer_id = l.customer_id and (j.address <> 'erased' or j.notes is not null or j.cancel_reason is not null or j.custom_fields <> '{}')) as unclean_jobs, (select count(*) from jobs.jobs j where j.business_id = l.business_id and j.customer_id = l.customer_id and j.deleted_at is null and j.status not in ('done', 'canceled')) as open_jobs from platform.erased_customers l) t",
    );
    // What is left of a login is counted only when the erase wiped it (B412) and no newer live
    // membership keeps it, as in identity.wipes_login. to_jsonb: a backup from before the migration
    // has no login_wiped column.
    // The name and phone of an outside tech (B652) are in a table an older backup doesn't have.
    const outsideColumns = Object.hasOwn(tables, "identity.outside_techs")
      ? " + coalesce((select num_nonnulls(o.name, o.phone) from identity.outside_techs o where o.business_id = l.business_id and o.user_id = l.user_id), 0)"
      : "";
    result.erased_members = await json(
      `select coalesce(json_agg(t order by t.business_id, t.user_id, t.erased_at), '[]') from (select l.business_id, l.user_id, l.erased_at, (select count(*) from identity.memberships m where m.business_id = l.business_id and m.user_id = l.user_id and m.deleted_at is null and m.created_at <= l.erased_at) as live_memberships, case when w.wiped then coalesce((select num_nonnulls(u.name, u.phone, u.username) from identity.users u where u.id = l.user_id), 0) + (select count(*) from auth.users a where a.id = l.user_id and a.phone is not null) else 0 end${outsideColumns} as personal_columns, case when w.wiped then (select count(*) from identity.user_logins g where g.user_id = l.user_id) else 0 end as logins from identity.erased_members l cross join lateral (select coalesce((to_jsonb(l) ->> 'login_wiped')::boolean, false) and not exists (select 1 from identity.memberships m join identity.businesses b on b.id = m.business_id and b.deleted_at is null where m.user_id = l.user_id and m.deleted_at is null and m.created_at > l.erased_at) as wiped) w) t`,
    );
    result.deleted_accounts = await json(
      "select coalesce(json_agg(t order by t.user_id), '[]') from (select l.user_id, coalesce((select num_nonnulls(u.name, u.phone, u.username) from identity.users u where u.id = l.user_id), 0) + (select count(*) from auth.users a where a.id = l.user_id and a.phone is not null) as personal_columns, (select count(*) from identity.user_logins g where g.user_id = l.user_id) as logins, (select count(*) from identity.memberships m where m.user_id = l.user_id and m.deleted_at is null) as live_memberships from identity.deleted_accounts l) t",
    );
    result.closed_businesses = await json(
      "select coalesce(json_agg(t order by t.business_id), '[]') from (select l.business_id, exists (select 1 from identity.businesses b where b.id = l.business_id and b.deleted_at is null) as still_open from identity.closed_businesses l) t",
    );
  }
  return result;
}

/** POSIX shell quote, for `pg-env` output that dump.sh evals. */
const shellQuote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  const [mode, ...args] = process.argv.slice(2);
  const files = () =>
    readdirSync(new URL("../supabase/migrations/", import.meta.url))
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort();
  // Reads the database the PG* env vars point at (dump.sh and restore.sh set them).
  const sql = psqlRunner({ args: PSQL_ARGS, env: {} }, process.env.PG_SNAPSHOT);
  const out = (line) => process.stdout.write(`${line}\n`);

  if (mode === "check" && args[0]) {
    const manifest = JSON.parse(readFileSync(args[0], "utf8"));
    const code = await runCheck({
      manifest,
      files: args[1] === "--stored" ? null : files(),
      read: () => readDatabase(sql, { settlements: true }),
      log: out,
      env: process.env,
      reErased: reErasedNextTo(args[0]),
    });
    process.exit(code);
  } else if (mode === "manifest" && args[0]) {
    const code = await writeManifest({
      read: () => readDatabase(sql),
      write: (text) => writeFileSync(args[0], text),
      log: out,
      env: process.env,
    });
    process.exit(code);
  } else if (mode === "same" && args[1]) {
    try {
      assertSameSource(
        JSON.parse(readFileSync(args[0], "utf8")),
        JSON.parse(readFileSync(args[1], "utf8")),
      );
    } catch (error) {
      out(`::error::${error.message}`);
      process.exit(1);
    }
  } else if (mode === "schemas") {
    out((await ourSchemas(sql)).join("\n"));
  } else if (mode === "pg-env" && process.env.DATABASE_URL) {
    // For `eval` in dump.sh only: the output holds the password and must never be printed.
    if (!URL.canParse(process.env.DATABASE_URL)) {
      // Never the value itself: it may hold the password.
      process.stderr.write("::error::DATABASE_URL is not a valid url\n");
      process.exit(1);
    }
    const { env } = psqlSettings(process.env.DATABASE_URL);
    out(
      Object.entries(env)
        .map(([name, value]) => `export ${name}=${shellQuote(value)}`)
        .join("\n"),
    );
  } else {
    out(
      "usage: restore-check.mjs check <manifest.json> [--stored] | manifest <out.json> | same <a.json> <b.json> | schemas | pg-env",
    );
    process.exit(2);
  }
}
