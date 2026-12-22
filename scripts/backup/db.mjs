// Backs up the database: `node scripts/backup/db.mjs hourly|daily|release`.
// Source: the PG* env vars (or DATABASE_URL). `daily` and `release` first restore their own archive
// into the throwaway Postgres in COPY_PGHOST, COPY_PGPORT and COPY_PGUSER and check it: a backup
// that doesn't restore is never stored. The month's first `daily` also makes the long-term copy, with
// every person erased (B231). Logs hold names and sizes only.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createBucket } from "./gcs.mjs";
import { databaseName, FULL_KINDS, monthlyName } from "./names.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const log = (line) => process.stdout.write(`${line}\n`);

// Every customer and every person, through the erase the app itself uses: a column it clears is
// cleared here too. Saved answers of the API go too: they repeat what was sent.
const ERASE_EVERYONE = `
begin;
insert into platform.erased_customers (business_id, customer_id, erased_at)
  select business_id, id, now() from customers.customers on conflict do nothing;
insert into identity.deleted_accounts (user_id, deleted_at)
  select id, now() from identity.users on conflict do nothing;
do $$ begin perform platform.re_erase(); end $$;
delete from platform.idempotency_keys;
commit;`;

const withoutSource = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^PG|^DATABASE_URL$/.test(name)),
);

/** Env of the throwaway Postgres; nothing of the source is left in it. */
function copyEnv(database = "postgres") {
  const { COPY_PGHOST, COPY_PGPORT = "5432", COPY_PGUSER = "postgres" } = process.env;
  if (!COPY_PGHOST) throw new Error("COPY_PGHOST is not set");
  return {
    ...withoutSource,
    PGHOST: COPY_PGHOST,
    PGPORT: COPY_PGPORT,
    PGUSER: COPY_PGUSER,
    PGDATABASE: database,
  };
}

/** Runs a command. Our scripts redact their own output; other tools' output is not shown. */
function run(step, command, args, { env = withoutSource, show = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: ["ignore", show ? "inherit" : "ignore", show ? "inherit" : "ignore"],
  });
  if (result.status !== 0) throw new Error(`${step} failed`);
}

const script = (step, args, env) => run(step, args[0], args.slice(1), { env, show: true });

const manifestOf = (dir) => JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

function pack(dir, archive) {
  run("pack", "tar", ["-czf", archive, "-C", dir, "."]);
  const opened = `${archive}.opened`;
  mkdirSync(opened, { mode: 0o700 });
  run("unpack", "tar", ["-xzf", archive, "-C", opened]);
  return opened;
}

/** Restores an opened archive into a new database and checks it against its manifest. */
function restoreAndCheck(dir, database) {
  script("restore", ["bash", "scripts/restore/restore.sh", dir, database], copyEnv());
  script(
    "restore check",
    ["node", "scripts/restore-check.mjs", "check", join(dir, "manifest.json"), "--stored"],
    copyEnv(database),
  );
}

async function store(bucket, name, archive, note) {
  await bucket.put(name, archive, "application/gzip");
  log(`backup: stored ${name} (${Math.ceil(statSync(archive).size / 1024)} kB, ${note})`);
}

/** The long-term copy: made from the restored copy after everyone in it was erased. */
async function storeMonthly({ bucket, work, database, name, source }) {
  run("erase everyone", "psql", ["-qX", "-v", "ON_ERROR_STOP=1", "-c", ERASE_EVERYONE], {
    env: copyEnv(database),
  });
  const dump = join(work, "monthly");
  script("monthly dump", ["bash", "scripts/restore/dump.sh", dump], copyEnv(database));
  // Money history is what this copy is for.
  const ledger = (dir) => JSON.stringify(Object.entries(manifestOf(dir).ledger).sort());
  if (ledger(dump) !== ledger(source)) throw new Error("monthly copy: the ledger differs");
  const archive = join(work, "monthly.tar.gz");
  // Its `erased` check covers everyone: they are all on the lists.
  restoreAndCheck(pack(dump, archive), `${database}_monthly`);
  await store(bucket, name, archive, "everyone erased, restored and checked");
}

export async function backup(kind, { bucket = createBucket(), now = new Date() } = {}) {
  const work = mkdtempSync(join(tmpdir(), "jovi-backup-"));
  const database = `jovi_backup_${process.pid}`;
  const checked = kind !== "hourly";
  try {
    const dump = join(work, "dump");
    script("dump", ["bash", "scripts/restore/dump.sh", dump], process.env);
    const archive = join(work, "db.tar.gz");
    const opened = pack(dump, archive);
    if (checked) restoreAndCheck(opened, database);
    else {
      for (const file of ["db.dump", "auth.dump"]) {
        run("read back", "pg_restore", ["--file=/dev/null", join(opened, file)]);
      }
    }
    await store(
      bucket,
      databaseName(kind, now),
      archive,
      checked ? "restored and checked" : "read back",
    );
    const monthly = monthlyName(now);
    if (kind === "daily" && !(await bucket.list(monthly)).length) {
      await storeMonthly({ bucket, work, database, name: monthly, source: opened });
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
    if (checked) {
      for (const name of [database, `${database}_monthly`]) {
        spawnSync("psql", ["-qX", "-c", `drop database if exists ${name}`], {
          env: copyEnv(),
          stdio: "ignore",
        });
      }
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kind = process.argv[2];
  if (!FULL_KINDS.includes(kind)) {
    log(`usage: db.mjs ${FULL_KINDS.join("|")}`);
    process.exit(2);
  }
  try {
    await backup(kind);
  } catch (error) {
    log(`::error::backup ${kind}: ${error.message}`);
    process.exit(1);
  }
}
