// Seeds the load test and mints its tokens (spec B180). Run by the workflow or by hand:
//   LOAD_DATABASE_URL=postgres:///jovi_load?host=/var/run/postgresql SUPABASE_URL=http://127.0.0.1:54321 \
//   LOAD_OUT_DIR=/tmp/load node scripts/load/seed.mjs
// Writes to LOAD_OUT_DIR: jwks.json (public key) and people.json (tokens: never upload or print).
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { personPlan } from "./call-mix.mjs";
import { makeSeedPlan } from "./seed-plan.mjs";
import { planToSql, quote } from "./seed-sql.mjs";
import { checkBaseUrl, checkTarget } from "./target-guard.mjs";
import { makeRunKeys, mintToken, runKeysFromPem } from "./tokens.mjs";

// Env is read here only.
const env = process.env;
const config = {
  databaseUrl: env.LOAD_DATABASE_URL ?? "",
  supabaseUrl: env.SUPABASE_URL ?? "",
  users: Number(env.LOAD_USERS ?? "20"),
  runId: env.LOAD_RUN_ID ?? `local-${Date.now()}`,
  randomSeed: Number(env.LOAD_RANDOM_SEED ?? "1"),
  runSeconds: Number(env.LOAD_RUN_SECONDS ?? "600"),
  outDir: env.LOAD_OUT_DIR ?? "",
  privateKeyPem: env.LOAD_JWT_PRIVATE_KEY ?? "",
  keyId: env.LOAD_JWT_KID || "load",
  // Set only for a remote target: its tokens are signed with LOAD_JWT_PRIVATE_KEY.
  baseUrl: env.LOAD_BASE_URL ?? "",
  allowedBaseUrls: env.LOAD_ALLOWED_BASE_URLS,
};

const say = (line) => process.stdout.write(`${line}\n`);

function fail(message) {
  console.error(`seed: ${message}`);
  process.exit(1);
}

/** Why psql stopped: its first line only, the rest can hold statements with seed data. */
export function stopReason(result) {
  return String(result.stderr || result.error?.message || "unknown").split("\n")[0];
}

/** Runs psql on the seed target; the url stays out of every message. */
function psql(args, input) {
  const result = spawnSync(
    "psql",
    ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", config.databaseUrl, ...args],
    {
      input,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    },
  );
  if (result.status !== 0) fail(`psql stopped: ${stopReason(result)}`);
  return result.stdout;
}

/** The claims the real token hook gives each seeded user, by user id. */
function hookClaims(userIds) {
  const sql = `select coalesce(jsonb_object_agg(u, identity.custom_access_token_hook(
      jsonb_build_object('user_id', u, 'claims', jsonb_build_object('sub', u, 'role', 'authenticated'))
    ) -> 'claims'), '{}'::jsonb)
  from unnest(array[${userIds.map(quote).join(", ")}]::uuid[]) u;`;
  return JSON.parse(psql(["-A", "-t"], sql));
}

/** Every business in a seeded user's claim must be one of this run's (permissions.md). */
export function claimsOutsidePlan(plan, claimsByUser) {
  const ours = new Set(plan.businesses.map((b) => b.id));
  return Object.entries(claimsByUser).flatMap(([userId, claims]) =>
    Object.keys(claims?.businesses ?? {})
      .filter((id) => !ours.has(id))
      .map((id) => `${userId} -> ${id}`),
  );
}

async function main() {
  if (!config.databaseUrl) fail("LOAD_DATABASE_URL is not set.");
  if (!config.supabaseUrl) fail("SUPABASE_URL is not set (the token issuer base).");
  if (!config.outDir) fail("LOAD_OUT_DIR is not set (a folder that is never uploaded).");
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(config.runId))
    fail("LOAD_RUN_ID must be letters, digits, - or _.");
  const target = checkTarget(config.databaseUrl, env);
  if (!target.ok) fail(target.reason);
  if (config.baseUrl) {
    const base = checkBaseUrl(config.baseUrl, config.allowedBaseUrls);
    if (!base.ok) fail(base.reason);
  }

  const plan = makeSeedPlan({
    users: config.users,
    runId: config.runId,
    randomSeed: config.randomSeed,
  });
  const started = Date.now();
  psql(["-o", "/dev/null"], planToSql(plan));
  say(
    `seeded ${plan.users.length} users, ${plan.businesses.length} businesses, ${plan.jobs.length} jobs in ${Math.round((Date.now() - started) / 1000)} s`,
  );

  const claims = hookClaims(plan.users.map((u) => u.id));
  const outside = claimsOutsidePlan(plan, claims);
  if (outside.length > 0) fail(`claims name businesses outside this run: ${outside.length}`);

  const keys = config.privateKeyPem
    ? await runKeysFromPem(config.privateKeyPem, config.keyId)
    : await makeRunKeys();
  const people = [];
  for (const membership of plan.memberships) {
    const user = { id: membership.userId };
    people.push({
      role: membership.role,
      userId: membership.userId,
      businessId: membership.businessId,
      token: await mintToken({
        keys,
        user,
        claims: claims[membership.userId] ?? {},
        supabaseUrl: config.supabaseUrl,
        runSeconds: config.runSeconds,
      }),
      plan: personPlan(plan, membership.userId, membership.businessId),
    });
  }

  mkdirSync(config.outDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(config.outDir, "jwks.json"), JSON.stringify(keys.jwks));
  const peopleFile = join(config.outDir, "people.json");
  writeFileSync(peopleFile, JSON.stringify(people), { mode: 0o600 });
  chmodSync(peopleFile, 0o600);
  say(`minted ${people.length} tokens (${config.outDir}/people.json, never upload it)`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
