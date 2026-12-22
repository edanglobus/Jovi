// The deploy smoke test (scripts/deploy-smoke.mjs) against the real routes and database, so a
// changed route breaks here in the PR and not in the deploy.
// Spec: agent-os/specs/2026-12-22-1700-safer-dev-deploys.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createFakeSessionMinter } from "./integrations/auth-session";
import { createFakeEmailSender } from "./integrations/email";
import type { Caller } from "./platform/http";
import { startTestDb, type TestDb } from "./platform/testing";

type RunDeploySmoke = (options: {
  baseUrl: string;
  envName: string;
  email: string;
  password: string;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  wait: (ms: number) => Promise<void>;
  log: (line: string) => void;
}) => Promise<boolean>;

const EMAIL = "smoke@example.com";
const PASSWORD = "blue-van-keys-42";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

/** The API with a session minter that fills the token like Supabase does, through our hook. */
async function apiWithTestOwner() {
  const email = createFakeEmailSender();
  const callers = new Map<string, Caller>();
  const minter = createFakeSessionMinter();
  const app = db.app({
    email,
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 0,
    sessionMinter: {
      ...minter,
      ensureEmailUser: async () => {
        const id = randomUUID();
        await db.admin`insert into auth.users (id) values (${id})`;
        return id;
      },
      mint: async (userId) => {
        const session = await minter.mint(userId);
        const event = JSON.stringify({ user_id: userId, claims: {} });
        const [row] = await db.admin<{ businesses: Caller["businesses"] }[]>`
          select identity.custom_access_token_hook(${event}::text::jsonb) -> 'claims' -> 'businesses'
            as businesses`;
        callers.set(session.accessToken, {
          userId,
          businesses: row?.businesses ?? {},
          sessionId: randomUUID(),
        });
        return session;
      },
    },
    verifyToken: async (token) => {
      const caller = callers.get(token);
      if (!caller) throw new Error("unknown test bearer");
      return caller;
    },
  });
  const post = (path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  await post("/auth/sign-up/codes", { email: EMAIL });
  const code = email.sent.at(-1)?.text.match(/\b(\d{6})\b/)?.[1];
  const made = await post("/auth/sign-up", { email: EMAIL, code, password: PASSWORD, name: "Sam" });
  expect(made.status).toBe(201);
  return app;
}

it("Given the real routes and database, when the deploy smoke test runs twice, then both pass, in one business, and every job it made is canceled", async () => {
  const app = await apiWithTestOwner();
  const script = new URL("../../../scripts/deploy-smoke.mjs", import.meta.url).href;
  const { runDeploySmoke } = (await import(script)) as { runDeploySmoke: RunDeploySmoke };
  const lines: string[] = [];
  const run = () =>
    runDeploySmoke({
      baseUrl: "https://api.test",
      envName: "dev",
      email: EMAIL,
      password: PASSWORD,
      // The web pages come from the built image, so only they are faked here.
      fetch: async (url, init) => {
        const { pathname, search } = new URL(url);
        if (pathname === "/") return new Response('<div id="root"></div>');
        if (pathname === "/config.json") return Response.json({ EXPO_PUBLIC_APP_ENV: "dev" });
        return app.request(`${pathname}${search}`, init);
      },
      wait: async () => undefined,
      log: (line) => lines.push(line),
    });

  expect(await run(), lines.join("\n")).toBe(true);
  expect(await run(), lines.join("\n")).toBe(true);

  const businesses = await db.admin`select id from identity.businesses where name = 'Deploy check'`;
  expect(businesses).toHaveLength(1);
  const jobs = await db.admin<{ status: string }[]>`select status from jobs.jobs`;
  expect(jobs.map((job) => job.status)).toEqual(["canceled", "canceled"]);
});
