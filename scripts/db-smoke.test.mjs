import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createdSchemas, missingMigrations, pgEnv, projectRef, runSmoke } from "./db-smoke.mjs";

const secrets = {
  SUPABASE_URL: "https://abcdefghijklmnop.supabase.co",
  DATABASE_URL:
    "postgresql://postgres.abcdefghijklmnop:hunter2pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_pubvalue123",
  SUPABASE_SECRET_KEY: "sb_secret_secretvalue456",
  SUPABASE_ACCESS_TOKEN: "sbp_tokenvalue789",
  GOOGLE_MAPS_API_KEY: "AIzaFakeMapsKeyValue000",
};

const files = {
  "20260101000000_one.sql": "create schema if not exists identity;\ncreate table identity.users();",
  "20260102000000_two.sql": "create schema jobs;",
};

/** A project where every check passes; pass overrides to break one thing. */
function fakeProject(over = {}) {
  const state = {
    applied: ["20260101000000", "20260102000000"],
    role: true,
    noRls: [],
    unreadable: [],
    status: { health: 200, jwks: 200, admin: 200, config: 200 },
    hook: { hook_custom_access_token_enabled: true },
    jwksKeys: [{ kid: "k1" }],
    ...over,
  };
  const sql = async (text) => {
    if (state.throwSql) throw new Error(`could not connect to ${secrets.DATABASE_URL}`);
    // Auth's tables for the 2-step code (B680): one row per table the owner can't read.
    if (text.includes("mfa_factors")) return state.unreadable;
    if (text.includes("schema_migrations")) return state.applied;
    if (text.includes("pg_roles")) return state.role ? ["1"] : [];
    if (text.includes("relrowsecurity")) return state.noRls;
    throw new Error(`unexpected sql: ${text}`);
  };
  const fetch = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const key = init.headers?.apikey ?? init.headers?.Authorization;
    let name = "config";
    let body = state.hook;
    if (path.endsWith("/auth/v1/health")) name = "health";
    if (path.endsWith("/jwks.json")) [name, body] = ["jwks", { keys: state.jwksKeys }];
    if (path.endsWith("/auth/v1/admin/users")) name = "admin";
    if (!key) return { status: 401, json: async () => ({}) };
    return { status: state.status[name], json: async () => body };
  };
  return { sql, fetch };
}

async function smoke(over = {}, env = secrets) {
  const out = [];
  const { sql, fetch } = fakeProject(over);
  const ok = await runSmoke({ env, files, sql, fetch, log: (line) => out.push(line) });
  return { ok, out: out.join("\n") };
}

describe("db smoke check", () => {
  it("Given a Supabase url like https://<ref>.supabase.co, when the project ref is read, then it is <ref>; for any other host it is empty", () => {
    assert.equal(projectRef("https://abcdefghijklmnop.supabase.co"), "abcdefghijklmnop");
    assert.equal(projectRef("https://abcdefghijklmnop.supabase.co/"), "abcdefghijklmnop");
    assert.equal(projectRef("http://127.0.0.1:54321"), "");
    assert.equal(projectRef("not a url"), "");
  });

  it("Given the migration files, when the schemas they create are read, then each `create schema` name is listed once", () => {
    const schemas = createdSchemas([
      "create schema if not exists identity;",
      "CREATE SCHEMA jobs; create schema identity;",
      "-- create schema of nothing",
    ]);
    assert.deepEqual(schemas, ["identity", "jobs"]);
  });

  it("Given migration files and a remote history missing one, when migrations are compared, then that check fails and names the missing version", async () => {
    assert.deepEqual(missingMigrations(Object.keys(files), ["20260101000000"]), ["20260102000000"]);
    const { ok, out } = await smoke({ applied: ["20260101000000"] });
    assert.equal(ok, false);
    assert.match(out, /fail migrations.*20260102000000/);
  });

  it("Given every check passes, when the smoke check runs, then it exits ok and prints one ok line per check", async () => {
    const { ok, out } = await smoke();
    assert.equal(ok, true);
    for (const name of [
      "settings",
      "key kinds",
      "migrations",
      "api role",
      "rls",
      "auth",
      "jwks",
      "secret key",
      "token hook",
      "maps key",
    ]) {
      assert.match(out, new RegExp(`^ok ${name}`, "m"), name);
    }
    assert.doesNotMatch(out, /^fail/m);
  });

  it("Given a table without RLS in one of our schemas, when the smoke check runs, then it fails and names the table", async () => {
    const { ok, out } = await smoke({ noRls: ["jobs.secret_table"] });
    assert.equal(ok, false);
    assert.match(out, /fail rls.*jobs\.secret_table/);
  });

  it("Given the owner of our functions can't read Auth's tables for the code, when the smoke check runs, then it fails and names the table", async () => {
    for (const table of [
      "auth.mfa_factors",
      "auth.mfa_amr_claims",
      "auth.sessions",
      "auth.users",
    ]) {
      const { ok, out } = await smoke({ unreadable: [table] });
      assert.equal(ok, false, `${table} can't be read, but the smoke check passed`);
      assert.match(out, new RegExp(`^fail .*${table.replace(".", "\\.")}`, "m"));
    }
  });

  it("Given the publishable and secret keys swapped, when the smoke check runs, then the key kind check fails", async () => {
    const env = {
      ...secrets,
      SUPABASE_PUBLISHABLE_KEY: secrets.SUPABASE_SECRET_KEY,
      SUPABASE_SECRET_KEY: secrets.SUPABASE_PUBLISHABLE_KEY,
    };
    const { ok, out } = await smoke({}, env);
    assert.equal(ok, false);
    assert.match(out, /fail key kinds/);
  });

  it("Given Auth answers 401 to the secret key, when the smoke check runs, then that check fails with the status code", async () => {
    const { ok, out } = await smoke({
      status: { health: 200, jwks: 200, admin: 401, config: 200 },
    });
    assert.equal(ok, false);
    assert.match(out, /fail secret key.*401/);
  });

  it("Given the custom access token hook is off, when the smoke check runs, then it fails: every token would carry no businesses", async () => {
    const { ok, out } = await smoke({ hook: { hook_custom_access_token_enabled: false } });
    assert.equal(ok, false);
    assert.match(out, /^fail token hook/m);
  });

  it("Given the Management API refuses the access token, when the smoke check runs, then the hook check warns with the status and the run still passes", async () => {
    const { ok, out } = await smoke({
      status: { health: 200, jwks: 200, admin: 200, config: 403 },
    });
    assert.equal(ok, true);
    assert.match(out, /^warn token hook: .*403/m);
  });

  it("Given GOOGLE_MAPS_API_KEY set, when the smoke check runs, then the maps key check is ok and never shows the key; not set, it warns and still passes", async () => {
    const set = await smoke();
    assert.match(set.out, /^ok maps key$/m);
    const { GOOGLE_MAPS_API_KEY: _, ...noKey } = secrets;
    const unset = await smoke({}, noKey);
    assert.equal(unset.ok, true);
    assert.match(unset.out, /^warn maps key: GOOGLE_MAPS_API_KEY not set/m);
    const failing = await smoke({ throwSql: true });
    assert.equal(failing.out.includes(secrets.GOOGLE_MAPS_API_KEY), false);
  });

  it("Given any check fails or throws, when the output is read, then no env value (url, password, key, token) appears in it", async () => {
    const runs = [
      await smoke({ throwSql: true }),
      await smoke({ status: { health: 500, jwks: 500, admin: 500, config: 500 } }),
      await smoke({}, { ...secrets, SUPABASE_URL: "" }),
    ];
    for (const { ok, out } of runs) {
      assert.equal(ok, false);
      for (const value of [...Object.values(secrets), "hunter2pw"]) {
        assert.equal(out.includes(value), false, `output shows ${value.slice(0, 12)}...`);
      }
    }
  });

  it("Given a SUPABASE_URL that is not https://<ref>.supabase.co, when the smoke check runs, then it fails before any key is sent", async () => {
    let sent = 0;
    const { sql } = fakeProject();
    for (const url of ["http://abcdefghijklmnop.supabase.co", "https://evil.example.com"]) {
      const out = [];
      const ok = await runSmoke({
        env: { ...secrets, SUPABASE_URL: url },
        files,
        sql,
        fetch: async () => {
          sent += 1;
          return { status: 200, json: async () => ({}) };
        },
        log: (line) => out.push(line),
      });
      assert.equal(ok, false);
      assert.match(out.join("\n"), /fail supabase url/);
    }
    assert.equal(sent, 0);
  });

  it("Given a database url, when it is turned into psql settings, then host, port, user, password and database go to PG* env vars and ssl is required", () => {
    assert.deepEqual(pgEnv(secrets.DATABASE_URL), {
      PGHOST: "aws-0-eu-west-1.pooler.supabase.com",
      PGPORT: "5432",
      PGUSER: "postgres.abcdefghijklmnop",
      PGPASSWORD: "hunter2pw",
      PGDATABASE: "postgres",
      PGSSLMODE: "require",
    });
    assert.equal(pgEnv("postgresql://u:p%40ss@h/db").PGPASSWORD, "p@ss");
  });
});

describe("db-migrate workflow", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/db-migrate.yml", import.meta.url),
    "utf8",
  );

  it("Given db-migrate.yml, when it is read, then it runs in each deploy to dev and by hand, from develop only, in the GitHub environment, one run per environment at a time", () => {
    assert.match(workflow, /workflow_call:/);
    assert.match(workflow, /workflow_dispatch:/);
    assert.match(workflow, /if: github\.ref == 'refs\/heads\/develop'/);
    assert.match(workflow, /environment: \$\{\{ inputs\.environment \|\| 'dev' \}\}/);
    assert.match(
      workflow,
      /concurrency:\n\s+group: db-migrate-\$\{\{ inputs\.environment \|\| 'dev' \}\}/,
    );
    assert.match(workflow, /cancel-in-progress: false/);
  });

  it("Given db-migrate.yml, when it is read, then the smoke check gets GOOGLE_MAPS_API_KEY from secrets", () => {
    const smokeStep = workflow.slice(workflow.indexOf("- name: Smoke check"));
    assert.match(smokeStep, /GOOGLE_MAPS_API_KEY: \$\{\{ secrets\.GOOGLE_MAPS_API_KEY \}\}/);
  });

  it("Given db-migrate.yml, when it is read, then the Supabase CLI is pinned and the push uses --remote with DATABASE_URL from secrets, never echoed", () => {
    assert.match(workflow, /DATABASE_URL: \$\{\{ secrets\.DATABASE_URL \}\}/);
    assert.match(workflow, /::add-mask::/);
    assert.match(
      workflow,
      /npx --yes supabase@\d+\.\d+\.\d+ db push --workdir "\$RUNNER_TEMP\/push" --remote="\$DATABASE_URL" --yes/,
    );
    assert.doesNotMatch(
      workflow,
      /echo[^\n]*\$(DATABASE_URL|SUPABASE_SECRET_KEY|SUPABASE_ACCESS_TOKEN|GOOGLE_MAPS_API_KEY)/,
    );
    assert.doesNotMatch(workflow, /^\s*set -[a-z]*x/m);
  });

  it("Given db-migrate.yml, when it pushes, then every push runs from a folder holding only the migrations, never the local supabase/config.jsonc (B246)", () => {
    assert.match(workflow, /cp -r supabase\/migrations "\$RUNNER_TEMP\/push\/supabase\/"/);
    const pushes = workflow.match(/db push[^\n]*/g) ?? [];
    assert.equal(pushes.length, 2);
    for (const push of pushes) assert.match(push, /--workdir "\$RUNNER_TEMP\/push"/);
  });
});
