// Spec: agent-os/specs/2026-12-15-1950-exit-plan
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// Loaded per test, so a missing module fails each test with its own reason.
const exitPlan = () => import("./exit-plan.mjs");

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

async function found(sql) {
  const { scan } = await exitPlan();
  return [...scan(sql)];
}

/** The short list, grouped by part, as in scripts/db/supabase-only.json. */
function fixtureList(over = {}) {
  return {
    auth: ["auth.uid", "auth.users"],
    storage: ["storage.objects"],
    pg_cron: ["extension pg_cron", "cron.schedule"],
    realtime: ["publication supabase_realtime"],
    roles: ["authenticated"],
    ...over,
  };
}

/** Fixture migrations that use every entry of fixtureList once. */
function fixtureMigrations(extra = []) {
  return [
    {
      file: "20260101000000_one.sql",
      sql: [
        "create table app.notes (id uuid primary key, owner uuid default auth.uid(), body text default 'hunter2-row');",
        "insert into app.notes (id, owner) select id, id from auth.users;",
        "grant select on app.notes to authenticated;",
        "create policy files on storage.objects for select using (owner = auth.uid());",
      ].join("\n"),
    },
    {
      file: "20260102000000_two.sql",
      sql: [
        "create extension if not exists pg_cron with schema pg_catalog;",
        "select cron.schedule('tidy', '0 3 * * *', 'select 1');",
        "alter publication supabase_realtime add table app.notes;",
      ].join("\n"),
    },
    ...extra,
  ];
}

/** A stub that makes every non-extension, non-publication entry of fixtureList. */
function fixtureStub(skip = "") {
  return [
    "create role authenticated nologin noinherit;",
    "create schema if not exists auth;",
    "create table if not exists auth.users (id uuid primary key);",
    "create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;",
    "create schema if not exists storage;",
    "create table if not exists storage.objects (id uuid primary key, owner uuid);",
    "create schema if not exists cron;",
    "create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ select 1::bigint $$;",
  ]
    .filter((line) => !skip || !line.includes(skip))
    .join("\n");
}

/** infra/README.md with the move checklist; `without` drops that part's line. */
function fixtureReadme(without = "") {
  const lines = ["auth", "storage", "pg_cron", "realtime", "roles"]
    .filter((part) => part !== without)
    .map((part) => `- \`${part}\`: what to replace or copy when moving`);
  return [
    "# Infra",
    "",
    "## Leaving Supabase (exit plan)",
    "",
    ...lines,
    "",
    "Run `scripts/exit-plan.sh` then `node scripts/exit-plan.mjs`.",
    "",
    "## Local checks",
    "",
  ].join("\n");
}

async function check({
  migrations = fixtureMigrations(),
  list = fixtureList(),
  stub = fixtureStub(),
  readme = fixtureReadme(),
} = {}) {
  const { runCheck } = await exitPlan();
  const out = [];
  const code = await runCheck({ migrations, list, stub, readme, log: (line) => out.push(line) });
  return { code, out: out.join("\n") };
}

describe("finding Supabase-only parts", () => {
  it("Given a migration that calls `auth.uid()` and reads `storage.objects`, when it is scanned, then it finds `auth.uid` and `storage.objects`", async () => {
    const sql = "create policy own on storage.objects for select using (owner = auth.uid());";

    const names = await found(sql);

    assert.ok(names.includes("auth.uid"), `found ${names}`);
    assert.ok(names.includes("storage.objects"), `found ${names}`);
  });

  it("Given a migration that grants to `authenticated`, `anon` and `service_role`, when it is scanned, then it finds those three roles", async () => {
    const sql =
      "grant select on app.notes to authenticated, anon;\ngrant all on app.notes to service_role;";

    const names = await found(sql);

    assert.deepEqual([...names].sort(), ["anon", "authenticated", "service_role"]);
  });

  it("Given a migration with `create extension if not exists pg_cron`, when it is scanned, then it finds `extension pg_cron`", async () => {
    const sql = "create extension if not exists pg_cron with schema pg_catalog;";

    const names = await found(sql);

    assert.ok(names.includes("extension pg_cron"), `found ${names}`);
  });

  it("Given a migration that adds a table to the `supabase_realtime` publication, when it is scanned, then it finds `publication supabase_realtime` and not a role named `supabase_realtime`", async () => {
    const sql = "alter publication supabase_realtime add table jobs.jobs;";

    const names = await found(sql);

    assert.deepEqual(names, ["publication supabase_realtime"]);
  });

  it("Given a Supabase name only inside a `--` or `/* */` comment, when it is scanned, then it is not found", async () => {
    const sql = [
      "-- reads auth.uid() and grants to anon",
      "/* storage.objects, vault.secrets,",
      "   service_role and supabase_realtime */",
      "create table app.notes (id uuid primary key); -- authenticated only",
    ].join("\n");

    const names = await found(sql);

    assert.deepEqual(names, []);
  });

  it("Given a name that only contains a role word (`authenticated_at`, `is_anon`), when it is scanned, then no role is found", async () => {
    const sql =
      "alter table app.notes add column authenticated_at timestamptz;\nselect is_anon, service_role_id from app.notes;";

    const names = await found(sql);

    assert.deepEqual(names, []);
  });

  it("Given a migration that uses `vault.secrets` or `net.http_post`, when it is scanned, then it finds them", async () => {
    const sql =
      "select net.http_post(url := (select decrypted_secret from vault.secrets where name = 'hook'));";

    const names = await found(sql);

    assert.ok(names.includes("vault.secrets"), `found ${names}`);
    assert.ok(names.includes("net.http_post"), `found ${names}`);
  });

  it("Given a table alias named `net` (`net.amount_cents`), when it is scanned, then nothing is found, but `net.http_get` is", async () => {
    const sql =
      "select net.amount_cents from money.splits net;\nselect net.http_get('https://example.com');";

    const names = await found(sql);

    assert.deepEqual(names, ["net.http_get"]);
  });

  it('Given quoted schemas (`"auth".uid()`, `"storage"."objects"`), when it is scanned, then it finds `auth.uid` and `storage.objects`', async () => {
    const sql = 'create policy own on "storage"."objects" for select using (owner = "auth".uid());';

    const names = await found(sql);

    assert.deepEqual([...names].sort(), ["auth.uid", "storage.objects"]);
  });

  it("Given a dollar-quoted body with a quote mark and a `--` comment, when it is scanned, then the comment is skipped and code in the body is found", async () => {
    const sql = [
      "comment on table app.notes is $$it's a note$$; -- auth.uid() is not used here",
      "create function app.me() returns uuid language sql as $body$",
      "  -- reads vault.secrets? no",
      "  select auth.users.id from auth.users limit 1",
      "$body$;",
      "select 'done';",
    ].join("\n");

    const names = await found(sql);

    assert.deepEqual(names, ["auth.users"]);
  });

  it("Given a Storage setting (`storage.operation`) compared with an operation name, when it is scanned, then the setting is found and the name is not, but a table in quoted SQL still is", async () => {
    const sql = [
      "select current_setting('storage.operation', true) = 'storage.object.get_authenticated';",
      "do $$ begin execute 'delete from storage.objects'; end $$;",
    ].join("\n");

    const names = await found(sql);

    assert.deepEqual([...names].sort(), ["setting storage.operation", "storage.objects"]);
  });
});

describe("the list", () => {
  it("Given the real migrations and `scripts/db/supabase-only.json`, when the check runs, then it passes and prints one ok line per part (auth, storage, pg_cron, realtime, roles)", () => {
    const { NODE_TEST_CONTEXT, ...env } = process.env;

    const result = spawnSync("node", ["scripts/exit-plan.mjs"], {
      cwd: repoRoot,
      encoding: "utf8",
      env,
    });

    const out = `${result.stdout ?? ""}${result.stderr ?? ""}`;
    assert.equal(result.status, 0, out);
    const okLines = out.split("\n").filter((line) => line.startsWith("ok "));
    assert.deepEqual(okLines.sort(), [
      "ok auth",
      "ok pg_cron",
      "ok realtime",
      "ok roles",
      "ok storage",
    ]);
    assert.doesNotMatch(out, /::error::/);
  });

  it("Given a migration that uses a Supabase-only part not on the list, when the check runs, then it fails and names the part and the first migration file that uses it", async () => {
    const migrations = fixtureMigrations([
      { file: "20260103000000_mfa.sql", sql: "select count(*) from auth.mfa_factors;" },
      { file: "20260104000000_mfa_again.sql", sql: "delete from auth.mfa_factors;" },
    ]);

    const { code, out } = await check({ migrations });

    assert.notEqual(code, 0);
    assert.match(out, /^::error::.*auth\.mfa_factors.*20260103000000_mfa\.sql/m);
    assert.doesNotMatch(out, /20260104000000_mfa_again\.sql/);
  });

  it("Given a list entry no migration uses, when the check runs, then it fails and names the entry", async () => {
    const list = fixtureList({ storage: ["storage.objects", "storage.buckets"] });
    const stub = `${fixtureStub()}\ncreate table if not exists storage.buckets (id text primary key);`;

    const { code, out } = await check({ list, stub });

    assert.notEqual(code, 0);
    assert.match(out, /^::error::.*storage\.buckets/m);
    assert.doesNotMatch(out, /^::error::.*storage\.objects/m);
  });

  it("Given a list entry (not an extension or publication) that `scripts/db/supabase-stub.sql` does not make, when the check runs, then it fails and names the entry", async () => {
    const stub = fixtureStub("auth.users");

    const { code, out } = await check({ stub });

    assert.notEqual(code, 0);
    assert.match(out, /^::error::.*auth\.users/m);
    // Extensions and the publication are made by the migrations, never by the stub.
    assert.doesNotMatch(out, /^::error::.*(extension pg_cron|publication supabase_realtime)/m);
  });

  it('Given a part on the list with no line in the "Leaving Supabase (exit plan)" section of `infra/README.md`, when the check runs, then it fails and names the part', async () => {
    const readme = fixtureReadme("realtime");

    const { code, out } = await check({ readme });

    assert.notEqual(code, 0);
    assert.match(out, /^::error::.*\brealtime\b/m);
    assert.doesNotMatch(out, /^::error::.*\bauth\b/m);
  });

  it("Given the check fails, when it exits, then the exit code is not zero and each problem is one `::error::` line with names and file names only", async () => {
    const migrations = fixtureMigrations([
      {
        file: "20260103000000_vault.sql",
        sql: "select decrypted_secret from vault.secrets where name = 'hunter2-secret';",
      },
    ]);
    const list = fixtureList({ roles: ["authenticated", "anon"] });

    const { code, out } = await check({ migrations, list, readme: fixtureReadme("roles") });

    assert.notEqual(code, 0);
    const errors = out.split("\n").filter((line) => line.startsWith("::error::"));
    // vault.secrets not on the list, anon used by no migration (and not in the stub), roles not
    // in the checklist.
    assert.ok(errors.length >= 3, `only ${errors.length} ::error:: lines`);
    assert.ok(errors.some((line) => line.includes("vault.secrets")));
    assert.ok(errors.some((line) => /\banon\b/.test(line)));
    assert.ok(errors.some((line) => /\broles\b/.test(line)));
    assert.doesNotMatch(out, /hunter2|decrypted_secret|select |where /i);
  });
});

/**
 * Fake psql on PATH: logs each call (args, PGDATABASE, PGOPTIONS) and fails a `-f` of any file
 * whose name contains `broken`, like a migration plain Postgres cannot run.
 */
function fakePsql() {
  const dir = mkdtempSync(join(tmpdir(), "jovi-exit-plan-fake-"));
  const calls = join(dir, "calls.log");
  writeFileSync(
    join(dir, "psql"),
    `#!/bin/sh
echo "psql $* | PGDATABASE=\${PGDATABASE:-} PGOPTIONS=\${PGOPTIONS:-}" >> "${calls}"
case "$*" in
  *broken*) echo "ERROR:  schema \\"pgsodium\\" does not exist" >&2; exit 3 ;;
esac
exit 0
`,
  );
  chmodSync(join(dir, "psql"), 0o755);
  const migrations = join(dir, "migrations");
  mkdirSync(migrations);
  const called = () => (existsSync(calls) ? readFileSync(calls, "utf8") : "");
  return { dir, migrations, called, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function runExitPlan(tools) {
  const { NODE_TEST_CONTEXT, DATABASE_URL, ...base } = process.env;
  const result = spawnSync("bash", ["scripts/exit-plan.sh", tools.migrations], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...base, PATH: `${tools.dir}:${process.env.PATH}`, PGHOST: "/nowhere" },
  });
  return { code: result.status, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

/** The throwaway database names that the script created and dropped. */
function databases(called) {
  const made = [...called.matchAll(/create database "?([a-z0-9_]+)/gi)].map((m) => m[1]);
  const dropped = [...called.matchAll(/drop database (?:if exists )?"?([a-z0-9_]+)/gi)].map(
    (m) => m[1],
  );
  return { made, dropped };
}

describe("plain Postgres (scripts/exit-plan.sh, fake psql)", () => {
  it("Given a stock Postgres with no pgTAP and no Supabase parts, when `scripts/exit-plan.sh` runs, then it loads the stub without pgTAP, applies every migration in order and exits 0", () => {
    const tools = fakePsql();
    try {
      // Written out of order: the script must sort them.
      for (const name of ["20260103000000_c.sql", "20260101000000_a.sql", "20260102000000_b.sql"]) {
        writeFileSync(join(tools.migrations, name), "select 1;\n");
      }

      const { code, out } = runExitPlan(tools);

      assert.equal(code, 0, out);
      const lines = tools.called().split("\n").filter(Boolean);
      const stubAt = lines.findIndex((line) => line.includes("scripts/db/supabase-stub.sql"));
      assert.ok(stubAt >= 0, "the stub was not loaded");
      assert.match(lines[stubAt], /jovi\.skip_pgtap\s*(=|to)\s*'?on/);
      const applied = lines.flatMap((line) =>
        [...line.matchAll(/\d{14}_[a-z]+\.sql/g)].map((m) => m[0]),
      );
      assert.deepEqual(applied, [
        "20260101000000_a.sql",
        "20260102000000_b.sql",
        "20260103000000_c.sql",
      ]);
      const firstMigrationAt = lines.findIndex((line) => line.includes("20260101000000_a.sql"));
      assert.ok(stubAt < firstMigrationAt, "the stub was loaded after a migration");
      for (const line of lines.filter((l) => /\d{14}_[a-z]+\.sql/.test(l))) {
        assert.match(line, /ON_ERROR_STOP=(1|on)/i);
      }
    } finally {
      tools.done();
    }
  });

  it("Given a migration that fails on plain Postgres, when `scripts/exit-plan.sh` runs, then it stops, names that migration file and exits not zero", () => {
    const tools = fakePsql();
    try {
      writeFileSync(join(tools.migrations, "20260101000000_a.sql"), "select 1;\n");
      writeFileSync(join(tools.migrations, "20260102000000_broken.sql"), "select 1;\n");
      writeFileSync(join(tools.migrations, "20260103000000_c.sql"), "select 1;\n");

      const { code, out } = runExitPlan(tools);

      assert.notEqual(code, 0);
      assert.match(out, /20260102000000_broken\.sql/);
      assert.doesNotMatch(tools.called(), /20260103000000_c\.sql/);
    } finally {
      tools.done();
    }
  });

  it("Given a `.sql` file without a version prefix in the migrations folder, when `scripts/exit-plan.sh` runs, then it is skipped, like `scripts/exit-plan.mjs` skips it", () => {
    const tools = fakePsql();
    try {
      writeFileSync(join(tools.migrations, "20260101000000_a.sql"), "select 1;\n");
      writeFileSync(join(tools.migrations, "notes.sql"), "select 1;\n");

      const { code, out } = runExitPlan(tools);

      assert.equal(code, 0, out);
      assert.match(tools.called(), /20260101000000_a\.sql/);
      assert.doesNotMatch(tools.called(), /notes\.sql/);
    } finally {
      tools.done();
    }
  });

  it("Given a run, when it ends, pass or fail, then its throwaway database is dropped", () => {
    for (const name of ["20260101000000_a.sql", "20260101000000_broken.sql"]) {
      const tools = fakePsql();
      try {
        writeFileSync(join(tools.migrations, name), "select 1;\n");

        runExitPlan(tools);

        const { made, dropped } = databases(tools.called());
        assert.equal(made.length, 1, `${name}: made ${made}`);
        assert.notEqual(made[0], "postgres");
        assert.deepEqual(dropped, made, `${name}: dropped ${dropped}`);
      } finally {
        tools.done();
      }
    }
  });
});

/** The text of one job (two-space key under `jobs:`), up to the next job. */
function jobText(workflow, name) {
  const jobs = workflow.slice(workflow.indexOf("\njobs:\n"));
  const start = jobs.search(new RegExp(`\\n  ${name}:\\n`));
  assert.ok(start >= 0, `no job ${name}`);
  const rest = jobs.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9_-]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

function readCi() {
  return readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
}

describe("CI job exit-plan", () => {
  it("Given ci.yml, when it is read, then job `exit-plan` runs `scripts/exit-plan.sh` and `node scripts/exit-plan.mjs` against a `postgres:17` service container", () => {
    const job = jobText(readCi(), "exit-plan");

    const shAt = job.indexOf("scripts/exit-plan.sh");
    const mjsAt = job.indexOf("node scripts/exit-plan.mjs");

    assert.match(job, /services:\n\s+postgres:\n\s+image: postgres:17\b/);
    assert.ok(shAt >= 0, "no step runs scripts/exit-plan.sh");
    assert.ok(mjsAt >= 0, "no step runs node scripts/exit-plan.mjs");
  });

  it("Given ci.yml, when it is read, then job `exit-plan` uses no secret and only `contents: read`", () => {
    const job = jobText(readCi(), "exit-plan");

    const permissions = job.match(/permissions:\n((?:\s{6}[a-z-]+: [a-z]+\n)+)/)?.[1] ?? "";

    assert.deepEqual(permissions.trim().split(/\n\s*/), ["contents: read"]);
    assert.doesNotMatch(job, /secrets\./);
    assert.doesNotMatch(job, /environment:/);
  });
});

function exitPlanSection(readme) {
  const start = readme.indexOf("## Leaving Supabase (exit plan)");
  assert.ok(start >= 0, 'no "Leaving Supabase (exit plan)" section in infra/README.md');
  const rest = readme.slice(start + 1);
  const next = rest.search(/\n## /);
  return next < 0 ? rest : rest.slice(0, next);
}

describe("move checklist", () => {
  it('Given `infra/README.md`, when it is read, then the "Leaving Supabase (exit plan)" section has one line per part on the list and says how to run the check and what to add for a new part', () => {
    const readme = readFileSync(new URL("../infra/README.md", import.meta.url), "utf8");
    const list = JSON.parse(
      readFileSync(new URL("./db/supabase-only.json", import.meta.url), "utf8"),
    );

    const section = exitPlanSection(readme);

    const items = section.split("\n").filter((line) => /^\s*- /.test(line));
    for (const part of Object.keys(list)) {
      const lines = items.filter((line) => new RegExp(`^\\s*- \\W*${part}\\b`).test(line));
      assert.equal(lines.length, 1, `part ${part} has ${lines.length} checklist lines`);
    }
    assert.match(section, /scripts\/exit-plan\.sh/);
    assert.match(section, /node scripts\/exit-plan\.mjs/);
    assert.match(section, /supabase-only\.json/);
    assert.match(section, /supabase-stub\.sql/);
  });
});

describe("exit-plan permissions", () => {
  it("Given a pull request from any branch, when job `exit-plan` runs, then it gets no secret and touches no hosted database (stock Postgres on the runner only)", () => {
    const workflow = readCi();
    const job = jobText(workflow, "exit-plan");
    const scriptPath = new URL("./exit-plan.sh", import.meta.url);
    assert.ok(existsSync(scriptPath), "scripts/exit-plan.sh is missing");

    const script = readFileSync(scriptPath, "utf8");

    assert.match(workflow, /^on:\n\s+pull_request:/m);
    // Its only condition is the plan (scripts/ci-plan.mjs), never who opened the PR.
    assert.deepEqual(job.match(/^\s+if:.*$/gm), [
      "    if: needs.spec-and-tests.outputs.exit-plan == 'true'",
    ]);
    assert.doesNotMatch(job, /secrets\.|environment:|DATABASE_URL|supabase /);
    assert.match(job, /PGHOST: (localhost|127\.0\.0\.1)\b/);
    assert.doesNotMatch(script, /DATABASE_URL|supabase\.co|supabase /);
  });
});
