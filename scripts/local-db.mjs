// `pnpm local:db` (and `pnpm local:db:stop`): starts the local Supabase (Docker) for running Jovi on your computer.
// Makes the local token signing key once (supabase/signing_keys.json, gitignored): the API
// takes only ES256/RS256 tokens. Then `supabase start` applies every migration.
// Guide: agent-os/product/local-run.md
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

/** The one pin for local runs (start and stop): config.jsonc needs CLI 3.x. */
export const SUPABASE_CLI = "supabase@3.7.0";

/** Local Postgres container, named by project_id in supabase/config.jsonc. */
export const DB_CONTAINER = "supabase_db_jovi";

const cli = (...args) => ["npx", "-y", SUPABASE_CLI, ...args];

/**
 * The commands to run, in order. A key file already there is kept, so tokens stay valid.
 * Last, the local `postgres` user (DATABASE_URL in .env.example) may act as jovi_api: the API
 * runs every call as that role (ADR 0014), and on Supabase `postgres` is not a superuser.
 * Hosted environments use their own jovi_api login instead (B50).
 */
export function plan({ hasKeys, stop = false }) {
  if (stop) return [cli("stop")];
  const steps = [];
  if (!hasKeys) steps.push(cli("gen", "signing-key", "--algorithm", "ES256"));
  steps.push(cli("start"));
  steps.push([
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
  ]);
  return steps;
}

function main() {
  const root = new URL("..", import.meta.url);
  const hasKeys = existsSync(new URL("supabase/signing_keys.json", root));
  const stop = process.argv[2] === "stop";
  for (const [command, ...args] of plan({ hasKeys, stop })) {
    // shell on Windows so npx resolves there too
    const run = spawnSync(command, args, {
      cwd: root,
      stdio: ["ignore", "inherit", "inherit"],
      shell: process.platform === "win32",
    });
    if (run.status !== 0) process.exit(run.status ?? 1);
  }
  if (!stop) console.warn("Local Supabase is up. Next: pnpm local:seed");
}

if (import.meta.url === `file://${process.argv[1]}`) main();
