// The browser test (B384): an owner logs in on the web and creates a job, against the built API
// and web, a real Postgres with every migration, and fakes for the vendors.
// Runs on promotion PRs (.github/workflows/browser-test.yml) and by hand: `pnpm e2e:web`.
// Spec: agent-os/specs/2026-12-22-1800-promotion-browser-test.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startAuthServer } from "./auth-server.mjs";

const root = resolve(import.meta.dirname, "../..");
const fromApi = createRequire(join(root, "apps/api/package.json"));
// Borrowed from packages/ui, like scripts/perf: one pinned Playwright in the repo.
const { chromium } = createRequire(join(root, "packages/ui/package.json"))("@playwright/test");
const postgresModule = fromApi("postgres");
const postgres = postgresModule.default ?? postgresModule;
const { hash } = fromApi("@node-rs/argon2");

const API_PORT = 8090;
const AUTH_PORT = 54390;
const web = `http://127.0.0.1:${API_PORT}`;
const owner = { email: "owner@example.com", password: randomBytes(12).toString("hex") };
const customer = {
  // On no other part of the page, so finding it means the job is really in the list.
  name: `Customer ${randomBytes(3).toString("hex")}`,
  phone: "(202) 555-0143",
  address: "1 Test Street, New York",
};
/** Screenshot and API log of a failed run. Test data only, no real person. */
const outDir = join(root, "scripts/e2e/out");

// psql and the postgres package pick different defaults; both read this.
process.env.PGHOST ??= "/var/run/postgresql";

const say = (line) => process.stdout.write(`${line}\n`);
const secret = () => randomBytes(32).toString("hex");

function database(command, privateDir) {
  const run = spawnSync(join(root, "scripts/load/local-stack.sh"), [command], {
    env: { ...process.env, LOAD_OUT_DIR: privateDir, LOAD_DB_NAME: "jovi_e2e" },
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (run.status !== 0) throw new Error(`local-stack.sh ${command} failed`);
}

function startApi({ databaseUrl, supabaseUrl, secretKey }) {
  const log = openSync(join(outDir, "api.log"), "w");
  return spawn(process.execPath, [join(root, "apps/api/dist/server.js")], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "production",
      APP_ENV: "local",
      PORT: String(API_PORT),
      LOG_LEVEL: "info",
      WEB_DIR: join(root, "apps/web/dist"),
      DATABASE_URL: databaseUrl,
      SUPABASE_URL: supabaseUrl,
      SUPABASE_SECRET_KEY: secretKey,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_test",
      TRUSTED_PROXY_COUNT: "0",
      LIMITS_HMAC_SECRET: secret(),
      RESERVED_NAMES_HMAC_SECRET: secret(),
    },
    stdio: ["ignore", log, log],
  });
}

async function untilHealthy() {
  for (let tries = 0; tries < 60; tries += 1) {
    const ok = await fetch(`${web}/health`).then(
      (answer) => answer.ok,
      () => false,
    );
    if (ok) return;
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error("The API did not start");
}

/** An owner who already signed up (that needs an emailed code) and set up a business. */
async function makeOwner(sql) {
  const id = randomUUID();
  const loginEmail = `${randomUUID()}@login.invalid`;
  await sql`insert into auth.users (id) values (${id})`;
  await sql`select identity.save_login_email(${id}, ${loginEmail})`;
  await sql`select identity.sign_up_account(${id}, ${owner.email}, ${await hash(owner.password)}, 'Test Owner', null)`;

  const post = async (path, body, token) => {
    const answer = await fetch(`${web}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
    return answer.json();
  };
  const { session } = await post("/auth/password-logins", {
    name: owner.email,
    password: owner.password,
  });
  await post(
    "/v1/businesses",
    {
      id: randomUUID(),
      name: "Browser Test Shop",
      timeZone: "America/New_York",
      tradePack: "locksmith",
    },
    session.accessToken,
  );
}

async function logInAndCreateJob(page) {
  await page.goto(web);
  await page.getByLabel("Email or username").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const newJob = page.getByRole("button", { name: "New job" }).first();
  await newJob.waitFor();
  say("ok log in");

  await newJob.click();
  const drawer = page.getByRole("dialog");
  await drawer.getByLabel("Name", { exact: true }).fill(customer.name);
  await drawer.getByLabel("Phone", { exact: true }).fill(customer.phone);
  await drawer.getByLabel("Address", { exact: true }).fill(customer.address);
  await drawer.getByRole("radiogroup", { name: "Job type" }).getByRole("radio").first().click();
  await drawer.getByRole("radio", { name: "Decide later" }).click();
  await drawer.getByRole("button", { name: "Create job" }).click();
  await drawer.waitFor({ state: "hidden" });
  say("ok create a job");

  // A fresh load, so the job must come from the API and the log in must have lasted.
  await page.goto(`${web}/jobs`);
  await page.getByRole("main").getByText(customer.name, { exact: true }).first().waitFor();
  say("ok the job is in the list after a reload");
}

async function main() {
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
    const auth = await startAuthServer({ sql, secretKey, webOrigin: web, port: AUTH_PORT });
    stops.push(auth.stop);
    const databaseUrl = readFileSync(join(privateDir, "api-database-url"), "utf8").trim();
    const api = startApi({ databaseUrl, supabaseUrl: auth.url, secretKey });
    stops.push(() => api.kill());
    await untilHealthy();
    await makeOwner(sql);

    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
    const browser = await chromium.launch(executablePath ? { executablePath } : {});
    stops.push(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(20_000);
    // The API's own PUBLIC_API_URL must be https, which this local stack is not.
    await page.route("**/config.json", async (route) => {
      const answer = await route.fetch();
      await route.fulfill({ json: { ...(await answer.json()), EXPO_PUBLIC_API_URL: web } });
    });
    const problems = [];
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    try {
      await logInAndCreateJob(page);
      if (problems.length > 0) throw new Error("the page threw an error");
    } catch (error) {
      await page.screenshot({ path: join(outDir, "failed.png") }).catch(() => undefined);
      for (const line of [...problems, ...auth.unknownCalls]) say(line);
      throw error;
    }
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

main().catch((error) => {
  console.error(`fail browser test: ${error.message}`);
  process.exit(1);
});
