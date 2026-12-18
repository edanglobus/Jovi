import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { DB_CONTAINER, plan, SUPABASE_CLI } from "./local-db.mjs";

const npx = (...args) => ["npx", "-y", SUPABASE_CLI, ...args];
const grant = [
  "docker",
  "exec",
  DB_CONTAINER,
  "psql",
  "-U",
  "postgres",
  "-d",
  "postgres",
  "-qAtc",
  "grant jovi_api to postgres",
];

test("Given no signing key yet, when local:db runs, then it makes an ES256 key before start", () => {
  assert.deepEqual(plan({ hasKeys: false }), [
    npx("gen", "signing-key", "--algorithm", "ES256"),
    npx("start"),
    grant,
  ]);
});

test("Given a signing key, when local:db runs, then it keeps the key, starts and lets postgres act as jovi_api", () => {
  assert.deepEqual(plan({ hasKeys: true }), [npx("start"), grant]);
});

test("Given the repo, then the signing key file is gitignored and the CLI is pinned", () => {
  const ignore = readFileSync(new URL("../.gitignore", import.meta.url), "utf8");
  assert.match(ignore, /^supabase\/signing_keys\.json$/m);
  assert.match(SUPABASE_CLI, /^supabase@\d+\.\d+\.\d+$/);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts["local:db"], "node scripts/local-db.mjs");
  assert.equal(pkg.scripts["local:db:stop"], "node scripts/local-db.mjs stop");
});

test("Given the Supabase config, then the db container name matches its project_id", () => {
  const config = readFileSync(new URL("../supabase/config.jsonc", import.meta.url), "utf8");
  const id = config.match(/"project_id": "([^"]+)"/)?.[1];
  assert.equal(DB_CONTAINER, `supabase_db_${id}`);
});

test("Given local:db:stop, then it only stops, with the same pinned CLI", () => {
  assert.deepEqual(plan({ hasKeys: true, stop: true }), [npx("stop")]);
});

test("Given every workflow, then no Supabase CLI call can read the local supabase/config.jsonc", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  for (const name of readdirSync(dir).filter((file) => /\.ya?ml$/.test(file))) {
    const workflow = readFileSync(new URL(name, dir), "utf8");
    // These push or link the local auth settings (test codes, open limits) to a hosted project
    assert.doesNotMatch(workflow, /supabase[@\w.]*\s+(config\s+push|link)\b/, name);
    for (const call of workflow.match(/supabase@[\d.]+ [^\n]*/g) ?? []) {
      assert.match(call, /--workdir "\$RUNNER_TEMP\/push"/, `${name}: ${call}`);
    }
  }
});
