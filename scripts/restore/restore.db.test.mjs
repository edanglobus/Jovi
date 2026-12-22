// Restore end to end on a local Postgres: seed a source, dump, restore into a new database, check.
// Run by `pnpm test:restore` (not part of `pnpm verify`, like `test:db`). Needs psql, pg_dump and
// a Postgres superuser reachable with the usual PG* variables. Never skipped: no Postgres fails.
// Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-18-2231-re-erase-after-restore,
// agent-os/specs/2026-12-22-1601-restore-reerase-people,
// agent-os/specs/2026-12-22-1806-restore-closed-businesses
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
// A child run (the drop test) passes its own prefix so it can look for leftovers.
const prefix =
  process.env.RESTORE_DB_PREFIX ?? `jovi_restore_${process.pid}_${Math.floor(Math.random() * 1e6)}`;
const source = `${prefix}_src`;
const work = mkdtempSync(join(tmpdir(), "jovi-restore-"));
const dumpDir = join(work, "dump");

/** Runs a command with PG* settings from the env, PGDATABASE set to `db`. */
function run(command, args, { db = "postgres", env = {} } = {}) {
  // A nested `node --test` must report on its own, not to this run's test runner.
  const { NODE_TEST_CONTEXT, ...base } = process.env;
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...base, PGDATABASE: db, ...env },
  });
  return { code: result.status, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function psql(db, sqlText) {
  const result = run("psql", ["-qAtX", "-v", "ON_ERROR_STOP=1", "-c", sqlText], { db });
  if (result.code !== 0) throw new Error(`psql on ${db} failed: ${result.out}`);
  return result.out.trim();
}

function psqlFile(db, file) {
  const result = run("psql", ["-qX", "-v", "ON_ERROR_STOP=1", "-f", file], { db });
  if (result.code !== 0) throw new Error(`psql -f ${file} on ${db} failed: ${result.out}`);
}

/** PG settings in use, never the password. */
function pgSettings() {
  return ["PGHOST", "PGPORT", "PGUSER", "PGDATABASE"]
    .map((name) => `${name}=${process.env[name] ?? "(default)"}`)
    .join(" ");
}

function ourDatabases(start = prefix) {
  return psql("postgres", `select datname from pg_database where datname like '${start}%'`)
    .split("\n")
    .filter(Boolean);
}

function dropOurDatabases(start = prefix) {
  for (const db of ourDatabases(start)) psql("postgres", `drop database if exists ${db}`);
}

let dumped = false;

/** Dumps the source once, the first time a test needs it. */
function dump() {
  if (dumped) return;
  const result = run("bash", ["scripts/restore/dump.sh", dumpDir], { db: source });
  assert.equal(result.code, 0, `dump.sh failed: ${result.out}`);
  dumped = true;
}

/** Restores the dump into a new database named `${prefix}_<name>`. */
function restore(name) {
  dump();
  const db = `${prefix}_${name}`;
  const result = run("bash", ["scripts/restore/restore.sh", dumpDir, db]);
  assert.equal(result.code, 0, `restore.sh failed: ${result.out}`);
  return db;
}

function check(db, dir = dumpDir) {
  return run("node", ["scripts/restore-check.mjs", "check", join(dir, "manifest.json")], {
    db,
  });
}

/** Restores the dump in `dir` into `${prefix}_<name>` and keeps restore.sh's output. */
function restoreWithLog(name, dir = dumpDir) {
  dump();
  const db = `${prefix}_${name}`;
  const result = run("bash", ["scripts/restore/restore.sh", dir, db]);
  assert.equal(result.code, 0, `restore.sh failed: ${result.out}`);
  return { db, out: result.out };
}

const keyPro = "00000000-0000-0000-0000-00000001830a";
const bobLocks = "00000000-0000-0000-0000-00000001830b";
const eli = "00000000-0000-0000-0000-0000000183f3";
const gina = "00000000-0000-0000-0000-0000000183f4";
// Ray was erased by Key Pro and Una deleted her account before the dump (seed). Dan (Bob Locks)
// is erased, and Zoe and Wes delete their accounts on the source after the dump; Wes was the only
// owner of Wes Keys, so it closes. Old Locks closed before the dump.
const ray = "00000000-0000-0000-0000-0000000183a2";
const una = "00000000-0000-0000-0000-0000000183a3";
const dan = "00000000-0000-0000-0000-0000000183b1";
const zoe = "00000000-0000-0000-0000-0000000183b2";
const wes = "00000000-0000-0000-0000-0000000183b3";
const wesKeys = "00000000-0000-0000-0000-00000001830c";
const oldLocks = "00000000-0000-0000-0000-00000001830d";
// Personal values of the people erased after the dump; none may reach a log.
const peopleValues =
  /5550018311|5550018312|5550018313|Wes Wye|Zoe Zed|zoe\.b357|zoe-b357@example\.com|\bDan\b/;
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const utcTime = "\\d{4}-\\d{2}-\\d{2}[ T][0-9:.]+(\\+00(:00)?|Z)?";
// Gina's personal values in the seed; none may reach a log after her erase.
const ginaValues =
  /5551118304|Gina Hart|gina@example\.com|4 Oak St|Gina gate 7788|7GINA44|moved away/;

/** The owner of Key Pro erases Gina on the source, the way the API calls it. */
function eraseGinaOnSource() {
  const answer = psql(
    source,
    `begin;
     insert into identity.role_permissions (business_id, role_id, permission_key)
       values ('${keyPro}', '00000000-0000-0000-0000-0000000183ad', 'customer.erase') on conflict do nothing;
     select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000183a0","role":"authenticated"}', true);
     select customers.erase('${keyPro}', '${gina}') ->> 'outcome';
     commit;`,
  );
  assert.match(answer, /erased/);
}

let erasedOnSource = false;

/**
 * After the dump, once: the owner of Key Pro erases Gina, the owner of Bob Locks erases Dan, and
 * Zoe and Wes delete their accounts, on the source, the way the API calls them.
 */
function eraseOnSourceOnce() {
  dump();
  if (erasedOnSource) return;
  eraseGinaOnSource();
  const member = psql(
    source,
    `begin;
     insert into identity.role_permissions (business_id, role_id, permission_key)
       values ('${bobLocks}', '00000000-0000-0000-0000-0000000183bd', 'team.erase') on conflict do nothing;
     select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000183b0","role":"authenticated"}', true);
     select identity.erase_member('${bobLocks}', '${dan}') ->> 'outcome';
     commit;`,
  );
  assert.match(member, /erased/);
  for (const person of [zoe, wes]) {
    const account = psql(
      source,
      `begin;
       select set_config('request.jwt.claims', '{"sub":"${person}","role":"authenticated"}', true);
       select identity.delete_my_account(true) ->> 'outcome';
       commit;`,
    );
    assert.match(account, /deleted/);
  }
  erasedOnSource = true;
}

/** Runs erased.sh with the given args on database `db`. */
function erased(args, db, env = {}) {
  return run("bash", ["scripts/restore/erased.sh", ...args], { db, env });
}

/** A source database like a hosted one: stub, every migration with its history row, the seed. */
function makeSource() {
  psql("postgres", `create database ${source}`);
  psqlFile(source, "scripts/db/supabase-stub.sql");
  // What the Supabase CLI keeps for `db push`.
  psql(
    source,
    "create schema supabase_migrations; create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text)",
  );
  const migrations = readdirSync(join(root, "supabase/migrations"))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort();
  for (const name of migrations) {
    psqlFile(source, `supabase/migrations/${name}`);
    const [version, ...rest] = name.replace(/\.sql$/, "").split("_");
    psql(
      source,
      `insert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${rest.join("_")}')`,
    );
  }
  psqlFile(source, "scripts/restore/seed.sql");
  return migrations.map((name) => name.split("_")[0]);
}

let versions = [];

describe("restore end to end", () => {
  before(() => {
    const probe = run("psql", ["-qAtX", "-c", "select 1"]);
    if (probe.code !== 0) {
      throw new Error(`no Postgres reachable with ${pgSettings()}: ${probe.out.trim()}`);
    }
    versions = makeSource();
  });

  after(() => {
    try {
      dropOurDatabases();
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });

  it("Given a source database with every migration and the seed, when it is dumped, restored into a new database and checked, then every check passes", () => {
    const copy = restore("copy");

    const { code, out } = check(copy);

    assert.equal(code, 0, out);
    for (const name of ["migrations", "row counts", "ledger sums", "settlements"]) {
      assert.match(out, new RegExp(`^ok ${name}$`, "m"));
    }
    assert.doesNotMatch(out, /^fail /m);
  });

  it("Given that restored copy with one ledger entry removed, when it is checked, then the ledger check fails for that business", () => {
    const copy = restore("no_entry");
    // Bob Locks' only entry, in no settlement. Append-only triggers are off in replica mode.
    psql(
      copy,
      "set session_replication_role = replica; delete from ledger.entries where id = '00000000-0000-0000-0000-0000000183d9'",
    );

    const { code, out } = check(copy);

    assert.notEqual(code, 0);
    assert.match(out, /^fail ledger sums\b.*00000000-0000-0000-0000-00000001830b/m);
    assert.doesNotMatch(out, /^fail ledger sums\b.*00000000-0000-0000-0000-00000001830a/m);
  });

  it("Given that restored copy with one migration row removed, when it is checked, then the migrations check fails and names it", () => {
    const copy = restore("no_migration");
    const gone = versions.at(-1);
    psql(copy, `delete from supabase_migrations.schema_migrations where version = '${gone}'`);

    const { code, out } = check(copy);

    assert.notEqual(code, 0);
    assert.match(out, new RegExp(`^fail migrations\\b.*${gone}`, "m"));
  });

  it("Given the restore, when it loads the Supabase stub, then it does not install pgTAP (a plain postgres image has none)", () => {
    const copy = restore("no_pgtap");

    const installed = psql(copy, "select count(*) from pg_extension where extname = 'pgtap'");

    assert.equal(installed, "0");
  });

  it("Given a dump taken before an owner erase and an account delete, and the newest lists exported after them, when the dump is restored and the lists applied, then the person holds no personal data and the check passes", () => {
    eraseOnSourceOnce();
    const newer = join(work, "dump-with-lists");
    cpSync(dumpDir, newer, { recursive: true });
    const exported = erased(["export", newer], source);
    assert.equal(exported.code, 0, `erased.sh export failed: ${exported.out}`);

    const { db: copy, out: restoreOut } = restoreWithLog("newer_lists", newer);
    const { code, out } = check(copy, newer);

    assert.match(restoreOut, /^re-erase: 5 erased again$/m);
    // The check reads it: only a replay of a person or a business may leave fewer rows (B398).
    assert.equal(
      readFileSync(join(newer, "re_erase_count"), "utf8"),
      "customers=1 members=1 accounts=2 businesses=1\n",
    );
    assert.equal(
      psql(
        copy,
        `select concat_ws('|', phone, name, email, last_address, (deleted_at is not null)::text) from customers.customers where id = '${gina}'`,
      ),
      "true",
    );
    assert.equal(
      psql(
        copy,
        `select concat_ws('|', name, phone, username, (deleted_at is not null)::text,
           (select count(*) from identity.memberships m where m.user_id = u.id and m.deleted_at is null),
           (select count(*) from identity.user_logins l where l.user_id = u.id),
           (select count(*) from auth.users a where a.id = u.id and a.phone is not null))
           from identity.users u where u.id in ('${dan}', '${zoe}') order by u.id`,
      ),
      "true|0|0|0\ntrue|0|0|0",
    );
    // B386: closed at the time it closed on the source.
    const closedAt = `select deleted_at from identity.businesses where id = '${wesKeys}'`;
    assert.notEqual(psql(copy, closedAt), "");
    assert.equal(psql(copy, closedAt), psql(source, closedAt));
    assert.equal(code, 0, out);
    assert.match(out, /^ok erased: 2 customers, 3 members, 3 accounts, 2 businesses$/m);
    assert.doesNotMatch(`${restoreOut}${out}`, ginaValues);
    assert.doesNotMatch(`${restoreOut}${out}`, peopleValues);
  });

  it("Given a restore without newer lists, when `restore.sh` ends, then it re-erased from the copy's own lists and printed how many; `erased.sh apply` with a dir writes the count to re_erase_count there", () => {
    const { db: copy, out } = restoreWithLog("own_lists");
    // Eli's, Ray's and Una's data back in the copy, as if this copy were older than their erases.
    psql(
      copy,
      `set session_replication_role = replica;
       update customers.customers set phone = '+15551118303', name = 'Eli Moss', last_address = '3 Bay St', deleted_at = null where id = '${eli}';
       update identity.users set name = 'Ray Vee', phone = '+15550018302', deleted_at = null where id = '${ray}';
       update identity.memberships set active = true, deleted_at = null where user_id = '${ray}';
       update identity.users set name = 'Una Yu', phone = '+15550018303', username = 'una.b357', deleted_at = null where id = '${una}';`,
    );

    // A runbook re-erase by hand: the dir holds no lists, so the copy's own lists are used.
    const manual = join(work, "manual-apply");
    mkdirSync(manual, { recursive: true });
    const again = erased(["apply", copy, manual], "postgres");

    assert.match(out, /^re-erase: 0 erased again$/m);
    assert.equal(again.code, 0, again.out);
    assert.match(again.out, /^re-erase: 3 erased again$/m);
    // restore-check.mjs reads it next to manifest.json.
    assert.equal(
      readFileSync(join(manual, "re_erase_count"), "utf8"),
      "customers=1 members=1 accounts=1 businesses=0\n",
    );
    assert.equal(
      psql(
        copy,
        `select concat_ws('|', phone, name, last_address, (deleted_at is not null)::text) from customers.customers where id = '${eli}'`,
      ),
      "true",
    );
    assert.equal(
      psql(
        copy,
        `select concat_ws('|', name, phone, username, (deleted_at is not null)::text,
           (select count(*) from identity.memberships m where m.user_id = u.id and m.deleted_at is null))
           from identity.users u where u.id in ('${ray}', '${una}') order by u.id`,
      ),
      "true|0\ntrue|0",
    );
    assert.doesNotMatch(
      again.out,
      /5551118303|Eli Moss|3 Bay St|Ray Vee|5550018302|Una Yu|5550018303|una\.b357/,
    );
  });

  it("Given `erased.sh export <dir>`, when it reads the source, then its session is read-only and it writes erased_customers.csv, erased_members.csv, deleted_accounts.csv and closed_businesses.csv holding only ids and times", () => {
    // A psql shim that logs the session options each call gets, then runs the real psql.
    const realPsql = run("bash", ["-c", "command -v psql"]).out.trim();
    const shimBin = join(work, "shim-bin");
    const seen = join(work, "pgoptions.log");
    mkdirSync(shimBin, { recursive: true });
    writeFileSync(
      join(shimBin, "psql"),
      `#!/bin/sh\necho "PGOPTIONS=$PGOPTIONS" >> "${seen}"\nexec "${realPsql}" "$@"\n`,
    );
    chmodSync(join(shimBin, "psql"), 0o755);
    const dir = join(work, "export-check");
    mkdirSync(dir, { recursive: true });

    const result = erased(["export", dir], source, { PATH: `${shimBin}:${process.env.PATH}` });

    assert.equal(result.code, 0, result.out);
    const calls = existsSync(seen) ? readFileSync(seen, "utf8").trim().split("\n") : [];
    assert.ok(calls.length > 0, "erased.sh export never ran psql");
    for (const call of calls) assert.match(call, /default_transaction_read_only=on/);
    const files = [
      [
        "erased_customers.csv",
        "business_id,customer_id,erased_at",
        `^${uuid},${uuid},${utcTime}$`,
        `${keyPro},${eli},`,
      ],
      [
        "erased_members.csv",
        "business_id,user_id,erased_at",
        `^${uuid},${uuid},${utcTime}$`,
        `${keyPro},${ray},`,
      ],
      ["deleted_accounts.csv", "user_id,deleted_at", `^${uuid},${utcTime}$`, `${una},`],
      ["closed_businesses.csv", "business_id,closed_at", `^${uuid},${utcTime}$`, `${oldLocks},`],
    ];
    for (const [name, header, shape, seeded] of files) {
      const path = join(dir, name);
      assert.ok(existsSync(path), `${name} was not written`);
      const [first, ...rows] = readFileSync(path, "utf8").split("\n").filter(Boolean);
      assert.equal(first, header, `${name} header`);
      assert.ok(rows.length >= 1, `no row in ${name}`);
      for (const row of rows)
        assert.match(row, new RegExp(shape), `${name} row is not only ids and times`);
      assert.ok(
        rows.some((row) => row.startsWith(seeded)),
        `the seeded row is not in ${name}`,
      );
    }
  });

  it("Given no reachable Postgres, when `pnpm test:restore` runs, then it fails with a message naming the PG settings; nothing is skipped", () => {
    const nowhere = join(work, "no-postgres-here");

    const result = run("pnpm", ["test:restore"], {
      env: {
        PGHOST: nowhere,
        PGPORT: "5999",
        NODE_OPTIONS: "--test-name-pattern=every check passes",
        RESTORE_DB_PREFIX: `${prefix}_child_nopg`,
      },
    });

    assert.notEqual(result.code, 0);
    assert.match(result.out, /no Postgres reachable/);
    assert.match(result.out, new RegExp(`PGHOST=${nowhere}`));
    assert.match(result.out, /PGPORT=5999/);
    assert.match(result.out, /# skipped 0/);
  });

  it("Given a test run, when it ends, pass or fail, then its source and restored databases are dropped", () => {
    const passing = `${prefix}_child_pass`;
    const failing = `${prefix}_child_fail`;
    // A pg_dump that always fails, so the failing run stops after its source database exists.
    const brokenBin = join(work, "broken-bin");
    mkdirSync(brokenBin, { recursive: true });
    writeFileSync(
      join(brokenBin, "pg_dump"),
      "#!/bin/sh\necho 'pg_dump broken on purpose' >&2\nexit 1\n",
    );
    chmodSync(join(brokenBin, "pg_dump"), 0o755);
    const child = (start, env = {}) =>
      run("node", ["--test", "scripts/restore/restore.db.test.mjs"], {
        env: {
          NODE_OPTIONS: "--test-name-pattern=every check passes",
          RESTORE_DB_PREFIX: start,
          ...env,
        },
      });

    const passed = child(passing);
    const failed = child(failing, { PATH: `${brokenBin}:${process.env.PATH}` });

    assert.equal(passed.code, 0, passed.out);
    assert.notEqual(failed.code, 0);
    assert.match(failed.out, /pg_dump broken on purpose/);
    assert.deepEqual(ourDatabases(passing), []);
    assert.deepEqual(ourDatabases(failing), []);
  });
});
