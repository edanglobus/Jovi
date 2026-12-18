import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  assert.match(pkg.scripts["local:db:stop"], new RegExp(SUPABASE_CLI.replace(/\./g, "\\.")));
});

test("Given the Supabase config, then the db container name matches its project_id", () => {
  const config = readFileSync(new URL("../supabase/config.jsonc", import.meta.url), "utf8");
  const id = config.match(/"project_id": "([^"]+)"/)?.[1];
  assert.equal(DB_CONTAINER, `supabase_db_${id}`);
});
