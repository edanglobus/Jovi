// The deploy smoke test (scripts/deploy-smoke.mjs) against the real routes and database, so a
// changed route breaks here in the PR and not in the deploy.
// Spec: agent-os/specs/2026-12-22-1700-safer-dev-deploys.
// Then odd characters in the texts of many modules: a 400 on the field, and no row changes.
// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571).
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

const email = createFakeEmailSender();
let phoneCount = 0;
const nextPhone = () => `+1512567${String(1000 + phoneCount++).padStart(4, "0")}`;

function makeApp() {
  const fake = createFakeSessionMinter({ users: [] });
  return db.app({
    email,
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 1,
    sessionMinter: {
      ...fake,
      ensureEmailUser: async () => {
        const id = randomUUID();
        await db.admin`insert into auth.users (id) values (${id})`;
        fake.users.push({ id, phone: "", email: `${randomUUID()}@login.invalid` });
        return id;
      },
    },
  });
}
let app: ReturnType<typeof makeApp>;

const call = (method: string, path: string, body: unknown, bearer?: string) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "10.9.0.1",
      "idempotency-key": randomUUID(),
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    body: JSON.stringify(body),
  });

async function ok<T>(asked: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await asked;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json().catch(() => undefined)) as T;
}

/** An owner, a tech (Ann) who joined by invite, and the jobs each route needs. */
async function shop() {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  const business = { name: "Key Pro", timeZone: "America/Chicago", tradePack: "locksmith" };
  const first = (await db.tokenFor(ownerId)).bearer;
  await ok(call("POST", "/v1/businesses", { id: businessId, ...business }, first), 201);
  const owner = (await db.tokenFor(ownerId)).bearer;

  const techPhone = nextPhone();
  const techId = await db.signUp(techPhone);
  const invite = await ok<{ token: string }>(
    call("POST", "/v1/invites", { businessId, phone: techPhone, name: "Ann" }, owner),
    201,
  );
  const joining = (await db.tokenFor(techId)).bearer;
  await ok(call("POST", "/v1/invites/join", { token: invite.token }, joining));
  const tech = (await db.tokenFor(techId)).bearer;

  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const newJob = async () => {
    const id = randomUUID();
    const job = { id, businessId, phone: nextPhone(), customerName: "Carla", customFields };
    const more = { address: "1 Main St, Austin", jobTypeId: type?.id, urgent: true };
    await ok(call("POST", "/v1/jobs", { ...job, ...more }, owner), 201);
    return id;
  };
  const assigned = async () => {
    const id = await newJob();
    const body = { businessId, techId, allowOverlap: true };
    await ok(call("POST", `/v1/jobs/${id}/assign`, body, owner));
    return id;
  };

  const held = await assigned();
  const done = await assigned();
  for (const status of ["on_the_way", "arrived"]) {
    await ok(call("POST", `/v1/jobs/${done}/status`, { businessId, status }, tech));
  }
  const close = { businessId, result: "done", amountCents: 10_000, parts: [] };
  await ok(call("POST", `/v1/jobs/${done}/close`, { ...close, paymentMethod: "card" }, tech));

  const draft = async (kind: "estimates" | "invoices") =>
    ok<{ estimate?: { id: string }; invoice?: { id: string } }>(
      call("POST", `/v1/jobs/${await newJob()}/${kind}`, { businessId }, owner),
      201,
    );
  const estimateId = (await draft("estimates")).estimate?.id;
  const invoiceId = (await draft("invoices")).invoice?.id;

  const to = `${randomUUID()}@example.com`;
  await ok(call("POST", "/auth/sign-up/codes", { email: to }), 202);
  const code = email.sent
    .filter((m) => m.to === to)
    .at(-1)
    ?.text.match(/\b(\d{6})\b/)?.[1];
  const account = { email: to, code, password: "blue-van-keys-42" };

  const free = await newJob();
  const other = await newJob();
  return {
    businessId,
    business,
    owner,
    tech,
    held,
    done,
    free,
    other,
    estimateId,
    invoiceId,
    account,
  };
}

/** Every row of the product's tables, so a saved row or a changed one shows. */
async function everyRow() {
  const tables = await db.admin<{ name: string }[]>`
    select format('%I.%I', table_schema, table_name) as name from information_schema.tables
     where table_schema in ('identity', 'jobs', 'ledger', 'documents', 'support')
       and table_type = 'BASE TABLE'
     order by 1`;
  const rows: Record<string, string[]> = {};
  for (const { name } of tables) {
    const found = await db.admin.unsafe(`select t::text as row from ${name} t order by 1`);
    rows[name] = found.map((one) => String(one.row));
  }
  return rows;
}

describe("odd characters at the routes (B571)", () => {
  it("Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved", async () => {
    app = makeApp();
    const s = await shop();
    const { businessId, owner, tech } = s;
    const line = (text: string) => ({ lines: [{ text, quantity: 1, unitCents: 500 }] });
    const feedback = { text: "Hi", screen: "me/help", appVersion: "1.0.0", device: "iPhone" };
    const send = (path: string, body: object, bearer = owner) => call("POST", path, body, bearer);
    const patch = (path: string, body: object) => call("PATCH", path, body, owner);
    const fields: [string, string, (bad: string) => Response | Promise<Response>][] = [
      [
        "handBackJob",
        "reason",
        (reason) => send(`/v1/jobs/${s.held}/hand-back`, { businessId, reason }, tech),
      ],
      [
        "correctJobAmount",
        "reason",
        (reason) =>
          send(`/v1/jobs/${s.done}/correct-amount`, { businessId, amountCents: 9000, reason }),
      ],
      [
        "createFixRequest",
        "note",
        (note) =>
          send(
            `/v1/jobs/${s.done}/fix-requests`,
            { businessId, reason: "wrong_price", note },
            tech,
          ),
      ],
      [
        "createEstimate",
        "note",
        (note) => send(`/v1/jobs/${s.free}/estimates`, { businessId, note }),
      ],
      [
        "createEstimate",
        "lines.0.text",
        (text) => send(`/v1/jobs/${s.other}/estimates`, { businessId, ...line(text) }),
      ],
      [
        "editEstimate",
        "note",
        (note) => patch(`/v1/estimates/${s.estimateId}`, { businessId, note }),
      ],
      [
        "editEstimate",
        "lines.0.text",
        (text) => patch(`/v1/estimates/${s.estimateId}`, { businessId, ...line(text) }),
      ],
      [
        "createInvoice",
        "note",
        (note) => send(`/v1/jobs/${s.free}/invoices`, { businessId, note }),
      ],
      [
        "createInvoice",
        "lines.0.text",
        (text) => send(`/v1/jobs/${s.other}/invoices`, { businessId, ...line(text) }),
      ],
      ["editInvoice", "note", (note) => patch(`/v1/invoices/${s.invoiceId}`, { businessId, note })],
      [
        "editInvoice",
        "lines.0.text",
        (text) => patch(`/v1/invoices/${s.invoiceId}`, { businessId, ...line(text) }),
      ],
      ...(["text", "screen", "device"] as const).map(
        (field): [string, string, (bad: string) => Response | Promise<Response>] => [
          "sendFeedback",
          field,
          (bad) =>
            send(`/v1/businesses/${businessId}/feedback`, { ...feedback, [field]: bad }, tech),
        ],
      ),
      [
        "createBusiness",
        "name",
        (name) => send("/v1/businesses", { ...s.business, id: randomUUID(), name }),
      ],
      ["updateBusinessDetails", "name", (name) => patch(`/v1/businesses/${businessId}`, { name })],
      [
        "createInvite",
        "name",
        (name) => send("/v1/invites", { businessId, phone: nextPhone(), name }),
      ],
      ["signUp", "name", (name) => call("POST", "/auth/sign-up", { ...s.account, name })],
    ];
    const before = await everyRow();

    const said: string[] = [];
    for (const [route, field, ask] of fields) {
      for (const [kind, bad] of [
        ["NUL", "Dead\u0000bolt"],
        ["half", "Dead\ud83dbolt"],
      ] as const) {
        const response = await ask(bad);
        const answer = (await response.json().catch(() => ({}))) as Partial<ApiError>;
        const { code, details } = answer.error ?? {};
        said.push(`${route} ${field} ${kind} -> ${response.status} ${code} ${details?.[0]?.path}`);
      }
    }

    expect(said).toEqual(
      fields.flatMap(([route, field]) =>
        ["NUL", "half"].map(
          (kind) => `${route} ${field} ${kind} -> 400 validation_failed ${field}`,
        ),
      ),
    );
    expect(await everyRow()).toEqual(before);
  }, 120_000);
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
describe("odd characters in the last inputs at the routes (B595)", () => {
  it("Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved", async () => {
    app = makeApp();
    const { businessId, owner } = await shop();
    const sessionToken = randomUUID();
    const address = { street: "1 Main St", unit: "4B", city: "Austin", region: "TX" };
    const place = { placeId: "ChIJ_one", name: "Key Pro", address: "1 Main St" };
    const details = (body: object) => call("PATCH", `/v1/businesses/${businessId}`, body, owner);
    const post = (path: string, body: object) => call("POST", path, body, owner);
    type Field = [string, string, (bad: string) => Response | Promise<Response>];
    const fields: Field[] = [
      ...(["street", "unit", "city", "region", "postalCode"] as const).map(
        (part): Field => [
          "updateBusinessDetails",
          `address.${part}`,
          (bad) =>
            details({ address: { ...address, postalCode: "78701", country: "US", [part]: bad } }),
        ],
      ),
      ...(["name", "address"] as const).map(
        (part): Field => [
          "updateBusinessDetails",
          `googlePlace.${part}`,
          (bad) => details({ googlePlace: { ...place, [part]: bad } }),
        ],
      ),
      [
        "suggestBusinessPlaces",
        "text",
        (text) =>
          post(`/v1/businesses/${businessId}/google-places/suggest`, { text, sessionToken }),
      ],
      [
        "suggestAddresses",
        "text",
        (text) => post("/v1/addresses/suggest", { businessId, text, sessionToken }),
      ],
      [
        "logInWithPassword",
        "name",
        (name) => call("POST", "/auth/password-logins", { name, password: "x" }),
      ],
      ["requestPasswordReset", "name", (name) => call("POST", "/auth/password-resets", { name })],
      [
        "confirmPasswordReset",
        "name",
        (name) =>
          call("POST", "/auth/password-resets/confirm", {
            name,
            code: "123456",
            password: "blue-van-keys-42",
          }),
      ],
      [
        "saveFilters",
        "name",
        (name) =>
          post("/v1/saved-filters", {
            businessId,
            name,
            filters: { paymentMethods: ["cash"] },
          }),
      ],
      [
        "startBusinessLogo",
        "fileName",
        (fileName) =>
          post(`/v1/businesses/${businessId}/logo`, {
            id: randomUUID(),
            fileName,
            mimeType: "image/png",
            sizeBytes: 10,
          }),
      ],
    ];
    const before = await everyRow();

    const said: string[] = [];
    for (const [route, field, ask] of fields) {
      for (const [kind, bad] of [
        ["NUL", "Dead\u0000bolt"],
        ["half", "Dead\ud83dbolt"],
      ] as const) {
        const response = await ask(bad);
        const answer = (await response.json().catch(() => ({}))) as Partial<ApiError>;
        const { code, details: wrong } = answer.error ?? {};
        said.push(`${route} ${field} ${kind} -> ${response.status} ${code} ${wrong?.[0]?.path}`);
      }
    }

    expect(said).toEqual(
      fields.flatMap(([route, field]) =>
        ["NUL", "half"].map(
          (kind) => `${route} ${field} ${kind} -> 400 validation_failed ${field}`,
        ),
      ),
    );
    expect(await everyRow()).toEqual(before);
  }, 120_000);
});
