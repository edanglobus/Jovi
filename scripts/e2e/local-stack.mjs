// The local stack both E2E tests run on (B384, B392): the built API, a real Postgres with every
// migration, a stand-in for Supabase Auth, and fakes for the vendors. Everything ends with the test.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startAuthServer } from "./auth-server.mjs";

const root = resolve(import.meta.dirname, "../..");
const fromApi = createRequire(join(root, "apps/api/package.json"));
const postgresModule = fromApi("postgres");
const postgres = postgresModule.default ?? postgresModule;
const { hash } = fromApi("@node-rs/argon2");

export const API_PORT = 8090;
export const AUTH_PORT = 54390;
export const apiUrl = `http://127.0.0.1:${API_PORT}`;
export const authUrl = `http://127.0.0.1:${AUTH_PORT}`;
/** Not a secret, and no real project's key: the stand-in never checks it. */
export const PUBLISHABLE_KEY = "sb_publishable_e2e_test";
/** Screenshots and logs of a failed run. Test data only, no real person. */
export const outDir = join(root, "scripts/e2e/out");

export const say = (line) => process.stdout.write(`${line}\n`);
export const newPassword = () => randomBytes(12).toString("hex");
const secret = () => randomBytes(32).toString("hex");

function database(command, privateDir) {
  const run = spawnSync(join(root, "scripts/load/local-stack.sh"), [command], {
    env: { ...process.env, LOAD_OUT_DIR: privateDir, LOAD_DB_NAME: "jovi_e2e" },
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (run.status !== 0) throw new Error(`local-stack.sh ${command} failed`);
}

function startApi({ databaseUrl, secretKey, env }) {
  const log = openSync(join(outDir, "api.log"), "w");
  return spawn(process.execPath, [join(root, "apps/api/dist/server.js")], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "production",
      APP_ENV: "local",
      PORT: String(API_PORT),
      LOG_LEVEL: "info",
      DATABASE_URL: databaseUrl,
      SUPABASE_URL: authUrl,
      SUPABASE_SECRET_KEY: secretKey,
      SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      TRUSTED_PROXY_COUNT: "0",
      LIMITS_HMAC_SECRET: secret(),
      RESERVED_NAMES_HMAC_SECRET: secret(),
      ...env,
    },
    stdio: ["ignore", log, log],
  });
}

async function untilHealthy() {
  for (let tries = 0; tries < 60; tries += 1) {
    const ok = await fetch(`${apiUrl}/health`).then(
      (answer) => answer.ok,
      () => false,
    );
    if (ok) return;
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error("The API did not start");
}

/** One call to the API: what it answers, or an error with the status and never the body. */
export async function callApi(path, { body, token } = {}) {
  const answer = await fetch(`${apiUrl}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return answer.json();
}

/** A person who already signed up (that needs an emailed code). */
export async function makeAccount(sql, { email, password, name }) {
  const id = randomUUID();
  const loginEmail = `${randomUUID()}@login.invalid`;
  await sql`insert into auth.users (id) values (${id})`;
  await sql`select identity.save_login_email(${id}, ${loginEmail})`;
  await sql`select identity.sign_up_account(${id}, ${email}, ${await hash(password)}, ${name}, null)`;
  return id;
}

/** A new token, so it holds the businesses the person is in now. */
export async function logIn({ email, password }) {
  const { session } = await callApi("/auth/password-logins", { body: { name: email, password } });
  return session.accessToken;
}

/** The person's new business, with its job types. */
export async function makeBusiness(person, { name, ...more }) {
  const token = await logIn(person);
  return callApi("/v1/businesses", {
    token,
    body: {
      id: randomUUID(),
      name,
      timeZone: "America/New_York",
      tradePack: "locksmith",
      ...more,
    },
  });
}

/**
 * Starts the stack, runs `test`, and takes everything down, also after a failure.
 * `test` gets the database owner's `sql`, the auth stand-in, and `onStop` for its own clean up.
 */
export async function withLocalStack({ env = {} }, test) {
  // psql and the postgres package pick different defaults; both read this.
  process.env.PGHOST ??= "/var/run/postgresql";
  const privateDir = mkdtempSync(join(tmpdir(), "jovi-e2e-"));
  const stops = [() => rmSync(privateDir, { recursive: true, force: true })];
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  try {
    // Before the start: a half-done migration must be cleaned up too.
    stops.push(() => database("down", privateDir));
    database("db", privateDir);
    const sql = postgres({ database: "jovi_e2e", onnotice: () => undefined });
    stops.push(() => sql.end());

    const secretKey = `sb_secret_${secret()}`;
    const auth = await startAuthServer({ sql, secretKey, webOrigin: apiUrl, port: AUTH_PORT });
    stops.push(auth.stop);
    const databaseUrl = readFileSync(join(privateDir, "api-database-url"), "utf8").trim();
    const api = startApi({ databaseUrl, secretKey, env });
    stops.push(() => api.kill());
    await untilHealthy();
    await test({ sql, auth, onStop: (stop) => stops.push(stop) });
  } finally {
    for (const stop of stops.reverse()) {
      try {
        await stop();
      } catch (error) {
        // The test's own error matters more, and the other stops must still run.
        say(`clean up: ${error.message}`);
      }
    }
  }
}
