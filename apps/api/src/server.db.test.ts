// The built API as the image holds it: dist and the native addon, nothing else.
// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "./platform/testing";

const apiDir = resolve(__dirname, "..");
const repoRoot = resolve(apiDir, "../..");
let db: TestDb;
let folder: string;
const running: ChildProcess[] = [];

beforeAll(async () => {
  execFileSync("pnpm", ["run", "build"], { cwd: apiDir, stdio: "pipe" });
  folder = mkdtempSync(join(tmpdir(), "jovi-dist-"));
  cpSync(join(apiDir, "dist"), join(folder, "dist"), { recursive: true });
  // As the Dockerfile: the native addon next to dist, links followed.
  const store = join(repoRoot, "node_modules/.pnpm");
  const argon = readdirSync(store).find((name) => name.startsWith("@node-rs+argon2@"));
  cpSync(
    join(store, argon as string, "node_modules/@node-rs"),
    join(folder, "node_modules/@node-rs"),
    {
      recursive: true,
      dereference: true,
    },
  );
  db = await startTestDb();
}, 180_000);

afterAll(async () => {
  for (const child of running) child.kill("SIGKILL");
  if (folder) rmSync(folder, { recursive: true, force: true });
  await db?.stop();
});

const freePort = () =>
  new Promise<number>((done) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });

async function start(env: Record<string, string> = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ["dist/server.js"], {
    cwd: folder,
    env: {
      PORT: String(port),
      TRUSTED_PROXY_COUNT: "0",
      LIMITS_HMAC_SECRET: "l".repeat(32),
      RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
      ...env,
    },
    stdio: "pipe",
  });
  running.push(child);
  let output = "";
  child.stdout?.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr?.on("data", (chunk) => {
    output += chunk;
  });
  return { child, port, output: () => output };
}

async function until<T>(what: () => Promise<T | undefined>, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const found = await what().catch(() => undefined);
    if (found !== undefined) return found;
    await new Promise((done) => setTimeout(done, 200));
  }
  return undefined;
}

const healthy = (port: number) =>
  until(
    async () => ((await fetch(`http://127.0.0.1:${port}/health`)).ok ? true : undefined),
    20_000,
  );

/** A sent invoice of a new business, so the built server's queue has one to work on. */
async function sentInvoice() {
  const ownerId = await db.signUp("+15125558410");
  let { bearer } = await db.tokenFor(ownerId);
  const app = db.app();
  const businessId = randomUUID();
  const call = async (path: string, body: object) => {
    const response = await app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${bearer}`,
        "idempotency-key": randomUUID(),
      },
      body: JSON.stringify(body),
    });
    expect(response.ok, await response.clone().text()).toBe(true);
    return response;
  };
  await call("/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  // The token made before the business does not name it.
  ({ bearer } = await db.tokenFor(ownerId));
  await db.admin`
    update identity.businesses
       set address_street = '100 Congress Ave', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const customerId = randomUUID();
  const jobId = randomUUID();
  await db.admin`
    insert into customers.customers (id, business_id, phone, name, email, last_address, job_count)
    values (${customerId}, ${businessId}, '+15125559410', 'Carla', 'carla@example.com', '1 Main St', 1)`;
  await db.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    select ${jobId}, ${businessId}, ${customerId}, id, '1 Main St', ${ownerId}
      from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const made = await call(`/v1/jobs/${jobId}/invoices`, {
    businessId,
    lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500 }],
  });
  const { invoice } = (await made.json()) as { invoice: { id: string } };
  await call(`/v1/invoices/${invoice.id}/send`, { businessId });
  return businessId;
}

const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((name) => join(dir, name));

describe("the built API", () => {
  it("Given the built API in a folder with only dist, when it starts, then /health answers and the PDF writer can build a file", async () => {
    const businessId = await sentInvoice();

    const server = await start({ DATABASE_URL: db.loginUrl });

    expect(await healthy(server.port), server.output()).toBe(true);
    // The server's own queue timer builds the PDF; the fake Storage and email take it.
    const done = await until(async () => {
      const [row] = await db.admin`
        select state from platform.queue
         where business_id = ${businessId} and kind = 'documents.email_invoice'`;
      return row?.state === "done" ? true : undefined;
    }, 40_000);
    server.child.kill("SIGKILL");
    expect(done, `no invoice item was done\n${server.output()}`).toBe(true);
  }, 90_000);

  it("Given a font file is missing, when the server starts, then it fails at start", async () => {
    // Inter (2) and Noto (6).
    const fonts = filesIn(join(folder, "dist")).filter((file) => file.endsWith(".ttf"));
    expect(fonts.map((file) => basename(file))).toHaveLength(8);

    rmSync(fonts[0] as string);
    const server = await start();

    const code = await until(async () => server.child.exitCode ?? undefined, 20_000);
    expect(code, server.output()).toBeGreaterThan(0);
  }, 60_000);
});
