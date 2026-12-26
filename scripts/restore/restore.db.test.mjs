// Restore end to end on a local Postgres: seed a source, dump, restore into a new database, check.
// Run by `pnpm test:restore` (not part of `pnpm verify`, like `test:db`). Needs psql, pg_dump and
// a Postgres superuser reachable with the usual PG* variables. Never skipped: no Postgres fails.
// Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-18-2231-re-erase-after-restore,
// agent-os/specs/2026-12-22-1601-restore-reerase-people,
// agent-os/specs/2026-12-22-1806-restore-closed-businesses,
// agent-os/specs/2026-12-22-2105-restore-login-wiped,
// agent-os/specs/2026-12-25-2200-job-by-link (b652.md),
// agent-os/specs/2026-12-26-1810-unreadable-answers (B742)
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

// B412. Kai is a tech in Key Pro and Bob Locks, Lou only in Key Pro (seed).
const ann = "00000000-0000-0000-0000-0000000183a1";
const kai = "00000000-0000-0000-0000-0000000183a4";
const lou = "00000000-0000-0000-0000-0000000183a5";
const kaiLouValues = /555001830[45]|Kai Kay|Lou Ell|(kai|lou)[.-]b412/;
const membersHeader = "business_id,user_id,erased_at,login_wiped";
/** A person this file adds to a copy. */
const extra = (n) => `00000000-0000-0000-0000-0000041200${n}`;

/** A copy of the source to change freely, so the other tests keep theirs. */
function copySource(name) {
  dump();
  const db = `${prefix}_${name}`;
  psql("postgres", `create database ${db} template ${source}`);
  return db;
}

/** Adds a row to the list of erased members; `wiped` is true, false or null. */
function listMember(db, business, person, at, wiped) {
  psql(
    db,
    `insert into identity.erased_members (business_id, user_id, erased_at, login_wiped)
     values ('${business}', '${person}', ${at}, ${wiped})`,
  );
}

/** What a person holds: name, phone, username, email logins, auth phones. */
function loginOf(db, person) {
  return psql(
    db,
    `select concat_ws('|', coalesce(u.name, '-'), coalesce(u.phone, '-'), coalesce(u.username, '-'),
       (select count(*) from identity.user_logins l where l.user_id = u.id),
       (select count(*) from auth.users a where a.id = u.id and a.phone is not null))
       from identity.users u where u.id = '${person}'`,
  );
}
const noLogin = "-|-|-|0|0";
const louLogin = "Lou Ell|+15550018305|lou.b412|1|1";

/** Businesses, by the last character of their id, where the person has a live membership. */
function liveIn(db, person) {
  return psql(
    db,
    `select coalesce(string_agg(right(business_id::text, 1), ',' order by business_id), '')
       from identity.memberships where user_id = '${person}' and deleted_at is null`,
  );
}

/** A lists folder with the given erased members file and three lists without rows. */
function listsFolder(name, header, rows) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "erased_customers.csv"), "business_id,customer_id,erased_at\n");
  writeFileSync(join(dir, "deleted_accounts.csv"), "user_id,deleted_at\n");
  writeFileSync(join(dir, "closed_businesses.csv"), "business_id,closed_at\n");
  writeMembers(dir, header, rows);
  return dir;
}
function writeMembers(dir, header, rows) {
  writeFileSync(join(dir, "erased_members.csv"), `${[header, ...rows].join("\n")}\n`);
}

/** What an apply could change, to compare before and after. */
function fingerprint(db) {
  return psql(
    db,
    `select md5(concat_ws('#',
       (select string_agg(l::text, ',' order by l::text) from identity.erased_members l),
       (select string_agg(u::text, ',' order by u.id) from identity.users u),
       (select string_agg(m::text, ',' order by m.id) from identity.memberships m),
       (select count(*) from identity.user_logins), (select count(*) from audit.log)))`,
  );
}

/** An apply that must stop on Lou's row: it says so, names the ids and changes nothing. */
function assertStopsOnLou(copy, dir) {
  const before = fingerprint(copy);

  const { code, out } = erased(["apply", copy, dir], "postgres");

  assert.notEqual(code, 0, out);
  assert.match(out, /::error::/);
  assert.ok(out.includes(keyPro) && out.includes(lou), `the ids are not named: ${out}`);
  assert.ok(!out.includes(kai), "a row with an answer is named");
  assert.doesNotMatch(out, kaiLouValues);
  assert.equal(fingerprint(copy), before, "the copy changed");
  assert.ok(!existsSync(join(dir, "re_erase_count")), "it wrote a count");
}

let wipedCopy;

/**
 * Once: after the dump Kai leaves Bob Locks and Lou joins it, then Key Pro erases both. The dump
 * from before is restored with the lists exported after, and checked.
 */
function restoreAfterMove() {
  if (wipedCopy) return wipedCopy;
  const moved = copySource("src_moved");
  psql(
    moved,
    `update identity.memberships set active = false, deleted_at = now()
      where business_id = '${bobLocks}' and user_id = '${kai}';
     insert into identity.memberships (business_id, user_id, role_id)
       values ('${bobLocks}', '${lou}', '00000000-0000-0000-0000-0000000183be');
     insert into identity.role_permissions (business_id, role_id, permission_key)
       values ('${keyPro}', '00000000-0000-0000-0000-0000000183ad', 'team.erase') on conflict do nothing;`,
  );
  for (const person of [kai, lou]) {
    const answer = psql(
      moved,
      `begin;
       select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000183a0","role":"authenticated"}', true);
       select identity.erase_member('${keyPro}', '${person}') ->> 'outcome';
       commit;`,
    );
    assert.match(answer, /erased/);
  }
  // The live erase itself: Kai's last business, not Lou's.
  assert.equal(loginOf(moved, kai), noLogin);
  assert.equal(loginOf(moved, lou), louLogin);
  const dir = join(work, "dump-moved");
  cpSync(dumpDir, dir, { recursive: true });
  const exported = erased(["export", dir], moved);
  assert.equal(exported.code, 0, `erased.sh export failed: ${exported.out}`);
  const { db } = restoreWithLog("moved", dir);
  wipedCopy = { db, checked: check(db, dir) };
  return wipedCopy;
}

/** Rows from before B412 (no saved value) for people in every state the export must tell apart. */
function addOlderRows(db) {
  psql(
    db,
    `set session_replication_role = replica;
     insert into auth.users (id, phone) values ('${extra(14)}', '+15550041214');
     insert into identity.users (id, name, phone, username, deleted_at) values
       ('${extra(10)}', null, null, null, '2026-11-20 10:00:00+00'),
       ('${extra(11)}', 'Left Name', null, null, '2026-11-01 10:00:00+00'),
       ('${extra(12)}', null, null, 'left.b412', '2026-11-01 10:00:00+00'),
       ('${extra(13)}', null, null, null, '2026-11-01 10:00:00+00'),
       ('${extra(14)}', null, null, null, '2026-11-01 10:00:00+00'),
       ('${extra(15)}', null, '+15550041215', null, '2026-11-01 10:00:00+00');
     insert into identity.user_logins (user_id, email, password_hash)
       values ('${extra(13)}', 'left-b412@example.com', '$argon2id$v=19$m=19456,t=2,p=1$left');
     insert into identity.erased_members (business_id, user_id, erased_at)
       select '${keyPro}', p::uuid, '2026-11-10 10:00:00+00'
         from unnest(array['${ann}', '${una}', '${extra(10)}', '${extra(11)}', '${extra(12)}',
                           '${extra(13)}', '${extra(14)}', '${extra(15)}', '${extra(16)}']) p;`,
  );
}

/** Exports `db` and gives each member row's login_wiped by person id (undefined: no such column). */
function exportedMembers(db, name) {
  const dir = join(work, name);
  const { code, out } = erased(["export", dir], db);
  assert.equal(code, 0, `erased.sh export failed: ${out}`);
  const [, ...rows] = readFileSync(join(dir, "erased_members.csv"), "utf8")
    .split("\n")
    .filter(Boolean);
  return new Map(rows.map((row) => [row.split(",")[1], row.split(",")[3]]));
}

let older;

/** The export of a source with older rows, once. */
function olderExport() {
  if (!older) {
    const db = copySource("src_older");
    addOlderRows(db);
    older = exportedMembers(db, "export-older");
  }
  return older;
}

// B652. Otis is an outside tech of Key Pro: a name and phone in outside_techs, no login (seed).
const otis = "00000000-0000-0000-0000-0000000183a9";
const otisValues = /Otis|5550018309/;
/** What is saved about Otis: name, phone, share, and if both his rows are marked removed. */
const otisIn = (db) =>
  psql(
    db,
    `select concat_ws('|', coalesce(o.name, '-'), coalesce(o.phone, '-'), o.tech_percent,
       o.deleted_at is not null, u.deleted_at is not null)
       from identity.outside_techs o join identity.users u on u.id = o.user_id
      where o.user_id = '${otis}'`,
  );

/** The line of the erased check on a copy. The other checks may fail: tests add rows by hand. */
function erasedLine(db) {
  const { out } = check(db);
  return out.split("\n").find((line) => /^(ok|fail) erased\b/.test(line)) ?? out;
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
       update customers.customers set phone = '+15551118303', name = 'Eli Moss', company = 'Moss LLC', properties = '[{"label": null, "address": "3 Bay St"}]', last_address = '3 Bay St', deleted_at = null where id = '${eli}';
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
        `select concat_ws('|', phone, name, company, nullif(properties, '[]'), last_address, (deleted_at is not null)::text) from customers.customers where id = '${eli}'`,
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

  it("Given `erased.sh export <dir>`, when it reads the source, then its session is read-only and it writes erased_customers.csv, erased_members.csv, deleted_accounts.csv and closed_businesses.csv holding only ids, times and t or f", () => {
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
        "business_id,user_id,erased_at,login_wiped",
        `^${uuid},${uuid},${utcTime},[tf]$`,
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
        assert.match(row, new RegExp(shape), `${name} row is not only ids, times and t or f`);
      assert.ok(
        rows.some((row) => row.startsWith(seeded)),
        `the seeded row is not in ${name}`,
      );
    }
  });

  // B412: the list says if an erase took the login.

  it("Given an older row (null) of a person who is not deleted, or was deleted after that erase, when it is exported, then login_wiped is f", () => {
    const rows = olderExport();

    assert.equal(rows.get(ann), "f");
    assert.equal(rows.get(extra(10)), "f");
  });

  it("Given an older row of a person deleted at exactly that erase's time, when it is exported, then login_wiped is t", () => {
    const rows = olderExport();

    assert.equal(rows.get(ray), "t");
  });

  it("Given an older row of a person deleted before that erase, when it is exported, then login_wiped is t with nothing personal left and empty with something left", () => {
    const rows = olderExport();

    assert.equal(rows.get(una), "t");
    // A name, a username, an email login, an auth phone, a phone.
    for (const n of [11, 12, 13, 14, 15]) assert.equal(rows.get(extra(n)), "", `person ${n}`);
    // No user row at all: not known either.
    assert.equal(rows.get(extra(16)), "");
  });

  it("Given a row with a saved value, when it is exported, then the file has the saved value, whatever the user row says", () => {
    const db = copySource("src_saved");
    // Ann is not deleted; Una was deleted at exactly this time.
    listMember(db, keyPro, ann, "'2026-11-10 10:00:00+00'", true);
    listMember(db, keyPro, una, "'2026-11-03 10:00:00+00'", false);

    const rows = exportedMembers(db, "export-saved");

    assert.equal(rows.get(ann), "t");
    assert.equal(rows.get(una), "f");
  });

  it("Given a source from before this change (no login_wiped column), when it is exported, then it works and each value follows the rules for older rows", () => {
    const db = copySource("src_no_column");
    psql(db, "alter table identity.erased_members drop column if exists login_wiped cascade");
    addOlderRows(db);

    const rows = exportedMembers(db, "export-no-column");

    assert.deepEqual(
      [ann, extra(10), ray, una, extra(11)].map((person) => rows.get(person)),
      ["f", "f", "t", "t", ""],
    );
  });

  it("Given a dump from before a person left Lock Co, and lists exported after Bright Home erased them, when the dump is restored and the lists applied, then the login is gone and the check passes", () => {
    const { db, checked } = restoreAfterMove();

    assert.equal(loginOf(db, kai), noLogin);
    assert.equal(checked.code, 0, checked.out);
    assert.doesNotMatch(checked.out, kaiLouValues);
  });

  it("Given a dump from before a person joined Lock Co, and lists exported after Bright Home erased them, when the dump is restored and the lists applied, then the login stays and the check passes", () => {
    const { db, checked } = restoreAfterMove();

    assert.equal(loginOf(db, lou), louLogin);
    assert.equal(liveIn(db, lou), "");
    assert.equal(checked.code, 0, checked.out);
  });

  it("Given a lists folder with an empty login_wiped on a row the copy does not have, when `erased.sh apply` runs, then it fails, names the business and user ids, and the copy is unchanged", () => {
    const copy = restore("no_answer");
    const dir = listsFolder("lists-no-answer", membersHeader, [
      `${keyPro},${kai},2026-12-20 10:00:00+00,t`,
      `${keyPro},${lou},2026-12-20 10:00:00+00,`,
    ]);

    assertStopsOnLou(copy, dir);
  });

  it("Given a lists folder from before this change (three columns) with a row the copy does not have, when `erased.sh apply` runs, then it fails the same way", () => {
    const copy = restore("three_columns");
    const dir = listsFolder("lists-three-columns", "business_id,user_id,erased_at", [
      `${keyPro},${lou},2026-12-20 10:00:00+00`,
    ]);

    assertStopsOnLou(copy, dir);
  });

  it("Given rows without an answer that the copy already has, when `erased.sh apply` runs, then it goes on", () => {
    const copy = restore("known_rows");
    const known = `${keyPro},${ray},2026-11-02 10:00:00+00`;
    const four = listsFolder("lists-known-four", membersHeader, [`${known},`]);
    const three = listsFolder("lists-known-three", "business_id,user_id,erased_at", [known]);

    for (const dir of [four, three]) {
      const { code, out } = erased(["apply", copy, dir], "postgres");

      assert.equal(code, 0, out);
      assert.match(out, /^re-erase: 0 erased again$/m);
    }
  });

  it("Given that folder with t or f filled in by hand, when `erased.sh apply` runs again, then it goes on and uses it", () => {
    const copy = restore("filled_in");
    // Kai is still in Bob Locks in this copy and Lou in no other business: the old rule would keep
    // Kai's login and wipe Lou's. An erase from before the seed made them members would be skipped.
    const at = psql(copy, "select now()");
    const rows = [kai, lou].map((person) => `${keyPro},${person},${at},`);
    const dir = listsFolder("lists-filled-in", membersHeader, rows);
    const first = erased(["apply", copy, dir], "postgres");
    writeMembers(dir, membersHeader, [`${rows[0]}t`, `${rows[1]}f`]);

    const { code, out } = erased(["apply", copy, dir], "postgres");

    assert.notEqual(first.code, 0, first.out);
    assert.equal(code, 0, out);
    assert.match(out, /^re-erase: 2 erased again$/m);
    assert.equal(loginOf(copy, kai), noLogin);
    assert.equal(loginOf(copy, lou), louLogin);
    assert.equal(liveIn(copy, lou), "");
    assert.equal(
      psql(
        copy,
        `select string_agg(login_wiped::text, ',' order by user_id) from identity.erased_members
          where user_id in ('${kai}', '${lou}')`,
      ),
      "true,false",
    );
  });

  it("Given a listed member erase (login_wiped true) and a listed account whose people have only an auth login in the copy, when `erased.sh apply` runs, then the check passes", () => {
    const copy = restore("auth_only");
    psql(
      copy,
      `insert into auth.users (id, phone, phone_confirmed_at) values
         ('${extra(31)}', '+15550041231', now()), ('${extra(32)}', '+15550041232', now())`,
    );
    const dir = listsFolder("lists-auth-only", membersHeader, [
      `${keyPro},${extra(31)},2026-12-20 10:00:00+00,t`,
    ]);
    writeFileSync(
      join(dir, "deleted_accounts.csv"),
      `user_id,deleted_at\n${extra(32)},2026-12-20 10:00:00+00\n`,
    );

    const { code, out } = erased(["apply", copy, dir], "postgres");

    assert.equal(code, 0, out);
    assert.match(out, /^re-erase: 2 erased again$/m);
    assert.match(erasedLine(copy), /^ok erased: /);
  });

  it("Given a row with login_wiped true and a copy where the person still has a name, phone, username, email login or auth phone, when the check runs, then the erased check fails and names only ids and counts", () => {
    const copy = restore("check_wiped");
    psql(
      copy,
      `set session_replication_role = replica;
       insert into auth.users (id, phone) values ('${extra(25)}', '+15550041225');
       insert into identity.users (id, name, phone, username, deleted_at) values
         ('${extra(21)}', 'Left Name', null, null, now()), ('${extra(22)}', null, '+15550041222', null, now()),
         ('${extra(23)}', null, null, 'left.b412', now()), ('${extra(24)}', null, null, null, now()),
         ('${extra(25)}', null, null, null, now()), ('${extra(26)}', null, null, null, now());
       insert into identity.user_logins (user_id, email, password_hash)
         values ('${extra(24)}', 'left-b412@example.com', '$argon2id$v=19$m=19456,t=2,p=1$left');`,
    );
    for (const n of [21, 22, 23, 24, 25, 26]) listMember(copy, keyPro, extra(n), "now()", true);

    const line = erasedLine(copy);

    assert.match(line, /^fail erased: /);
    for (const n of [21, 22, 23, 24, 25]) {
      assert.match(line, new RegExp(`${extra(n)}[^;]*\\b1\\b`), `person ${n} is not named`);
    }
    assert.ok(!line.includes(extra(26)), "a clean person is named");
    assert.doesNotMatch(line, /Left Name|1555004122|left[.-]b412|@/);
  });

  it("Given a row with login_wiped true and a live membership in an open business from after the erase, when the check runs, then that person does not fail it", () => {
    const copy = restore("check_newer");
    // Erased an hour ago in a business they are not in here; Lou's membership in Key Pro and Kai's
    // two are newer. Ann's only newer one is in a closed business, so she fails.
    psql(
      copy,
      `set session_replication_role = replica;
       update identity.memberships set business_id = '${oldLocks}' where user_id = '${ann}'`,
    );
    for (const person of [kai, lou, ann]) {
      listMember(copy, wesKeys, person, "now() - interval '1 hour'", true);
    }

    const line = erasedLine(copy);

    assert.ok(!line.includes(kai) && !line.includes(lou), line);
    assert.match(line, new RegExp(`^fail erased: .*${ann}`));
  });

  it("Given a row with login_wiped false or null and a person with a login, when the check runs, then the erased check is ok", () => {
    const copy = restore("check_kept");
    listMember(copy, wesKeys, kai, "now()", false);
    listMember(copy, wesKeys, lou, "now()", null);

    const line = erasedLine(copy);

    assert.match(line, /^ok erased: /);
  });

  it("Given a copy without the login_wiped column, when the check runs, then it does not fail for it (the release backup runs before the migration)", () => {
    const copy = restore("check_no_column");
    psql(copy, "alter table identity.erased_members drop column if exists login_wiped cascade");

    const { code, out } = check(copy);

    assert.equal(code, 0, out);
    assert.match(out, /^ok erased: /m);
  });

  // B652: outside techs are in the list of erased members.

  it("Given an erased outside tech, when a backup is restored and replayed, then the name and phone are gone and the check passes", () => {
    const removed = copySource("src_outside");
    const answer = psql(
      removed,
      `begin;
       insert into identity.role_permissions (business_id, role_id, permission_key)
         values ('${keyPro}', '00000000-0000-0000-0000-0000000183ad', 'team.erase') on conflict do nothing;
       select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000183a0","role":"authenticated"}', true);
       select identity.remove_outside_tech('${keyPro}', '${otis}');
       commit;`,
    );
    const dir = join(work, "dump-outside");
    cpSync(dumpDir, dir, { recursive: true });
    const exported = erased(["export", dir], removed);
    assert.equal(exported.code, 0, `erased.sh export failed: ${exported.out}`);

    const { db: copy, out: restoreOut } = restoreWithLog("outside", dir);
    const { code, out } = check(copy, dir);

    // The dump itself is from before: he is in it.
    assert.equal(otisIn(source), "Otis Reed|+15550018309|45|f|f");
    assert.equal(otisIn(removed), "-|-|45|t|t", answer);
    // More than him when an earlier test erased people on the source.
    assert.match(restoreOut, /^re-erase: [1-9]\d* erased again$/m);
    assert.equal(otisIn(copy), "-|-|45|t|t");
    assert.equal(code, 0, out);
    assert.doesNotMatch(`${restoreOut}${out}`, otisValues);
  });

  it("Given a listed outside tech whose name and phone are still in the copy, when the check runs, then the erased check fails and names only ids and counts", () => {
    const copy = restore("check_outside");
    listMember(copy, keyPro, otis, "now()", true);

    const line = erasedLine(copy);

    assert.match(line, new RegExp(`^fail erased: .*${otis}[^;]*\\b2 personal columns`));
    assert.doesNotMatch(line, otisValues);
  });

  it("Given a copy from before outside techs (no such table), when the check runs, then the erased check is ok", () => {
    const copy = restore("check_no_outside");
    psql(copy, "drop table identity.outside_techs cascade");

    const line = erasedLine(copy);

    assert.match(line, /^ok erased: /);
  });

  // B742: a copy from before an erase can hold a job that was open then.

  const opal = "00000000-0000-0000-0000-0000000742f1";
  const opalJob = "00000000-0000-0000-0000-0000000742c1";
  const opalValues = /5557420011|Opal Orr|8 Reed St|Opal gate/;
  /** Opal, a customer of Key Pro with a job Ann is on the way to. */
  const addOpal = (db) =>
    psql(
      db,
      `insert into customers.customers (id, business_id, phone, name, last_address, job_count)
         values ('${opal}', '${keyPro}', '+15557420011', 'Opal Orr', '8 Reed St', 1);
       insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, notes, created_by, status, tech_id)
         values ('${opalJob}', '${keyPro}', '${opal}', '00000000-0000-0000-0000-0000000183e1', '8 Reed St',
                 'Opal gate 11', '00000000-0000-0000-0000-0000000183a0', 'on_the_way', '${ann}');`,
    );

  it("Given a dump from before the erase with an open job, and lists exported after it, when it is restored and the lists applied, then the job is canceled and every check passes", () => {
    const later = copySource("src_open_job");
    addOpal(later);
    const dir = join(work, "dump-open-job");
    const dumpedOpen = run("bash", ["scripts/restore/dump.sh", dir], { db: later });
    assert.equal(dumpedOpen.code, 0, `dump.sh failed: ${dumpedOpen.out}`);
    // After the dump the owner cancels the job, then erases Opal, the way the API calls them.
    const answer = psql(
      later,
      `begin;
       insert into identity.role_permissions (business_id, role_id, permission_key)
         select '${keyPro}', '00000000-0000-0000-0000-0000000183ad', k
           from unnest(array['customer.erase', 'job.cancel', 'job.view_all']) k on conflict do nothing;
       select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000183a0","role":"authenticated"}', true);
       select jobs.cancel_job('${keyPro}', '${opalJob}', 'Opal gate shut') ->> 'outcome';
       select customers.erase('${keyPro}', '${opal}') ->> 'outcome';
       commit;`,
    );
    assert.match(answer, /^canceled\nerased$/m);
    const exported = erased(["export", dir], later);
    assert.equal(exported.code, 0, `erased.sh export failed: ${exported.out}`);

    const { db: copy, out: restoreOut } = restoreWithLog("open_job", dir);
    const { code, out } = check(copy, dir);

    const jobIn = (db) =>
      psql(
        db,
        `select concat_ws('|', j.status, j.closed_at = l.erased_at, coalesce(j.closed_by::text, 'no one'), j.tech_id, j.address)
           from jobs.jobs j join platform.erased_customers l on l.customer_id = j.customer_id where j.id = '${opalJob}'`,
      );
    assert.equal(jobIn(copy), `canceled|t|no one|${ann}|erased`);
    assert.equal(code, 0, out);
    assert.doesNotMatch(out, /^fail /m);
    assert.doesNotMatch(`${restoreOut}${out}`, opalValues);
  });

  it("Given a copy where a listed customer has an open job, when it is checked, then the erased check fails and names only ids and counts", () => {
    const copy = copySource("check_open_job");
    addOpal(copy);
    // On the list and clean, as the erase before B742 left them: only the job is still open.
    psql(
      copy,
      `insert into platform.erased_customers (business_id, customer_id, erased_at) values ('${keyPro}', '${opal}', now());
       set session_replication_role = replica;
       update customers.customers set phone = null, name = null, last_address = null, deleted_at = now() where id = '${opal}';
       update jobs.jobs set address = 'erased', notes = null where id = '${opalJob}';`,
    );

    const line = erasedLine(copy);

    assert.match(line, new RegExp(`^fail erased: .*${opal}[^;]*\\b1 open jobs\\b`));
    // Eli is listed too, with only a canceled job.
    assert.ok(!line.includes(eli), line);
    assert.doesNotMatch(line, opalValues);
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
