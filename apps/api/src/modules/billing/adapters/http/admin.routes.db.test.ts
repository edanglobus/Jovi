// The admin page's routes on a real database: what they answer, two admins at once, and the email of
// a change (B681). Who may and the raw writes: supabase/tests/billing_admin.sql.
// Specs: agent-os/specs/2026-12-25-2350-paid-features/b681.md, b848.md, b853.md
import { randomInt, randomUUID } from "node:crypto";
import type {
  AdminBusiness,
  AdminBusinessRow,
  AdminChange,
  AdminPlan,
  AdminSwitch,
  ApiError,
} from "@jovi/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AppDeps } from "../../../../app";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createLogger } from "../../../../platform/logger";
import {
  codeClaims,
  createSignedTokens,
  inOrderAtRow,
  type SignedTokens,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

const SEARCH = "/v1/admin/businesses/search";
const CHANGES = "/v1/admin/changes";
const SUPPORT = "support@jovi.test";
const asPlan = { choice: "plan", monthLimit: null, endsAt: null };

let db: TestDb;
let tokens: SignedTokens;

beforeAll(async () => {
  db = await startTestDb();
  tokens = await createSignedTokens();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

// The list and the emails are about everyone, so each test starts with no business and no admin.
beforeEach(async () => {
  await db.admin`delete from platform.admins`;
  await db.admin`delete from platform.outbox where name = 'AdminChangeSaved'`;
  await db.admin`update identity.businesses set deleted_at = now() where deleted_at is null`;
  await db.admin`update billing.features set paused_since = null`;
});

interface Person {
  id: string;
  email: string;
  phone: string;
}

/** A login with an email; Auth's own row has only a placeholder (ADR 0015). */
async function person(name: string | null, email = `p-${randomUUID()}@people.test`) {
  const id = randomUUID();
  const phone = `+1555${randomInt(1_000_000, 9_999_999)}`;
  await db.admin`insert into auth.users (id, email) values (${id}, ${`${id}@login.invalid`})`;
  await db.admin`insert into identity.user_logins (user_id, email) values (${id}, ${email})`;
  if (name !== null)
    await db.admin`insert into identity.users (id, name, phone) values (${id}, ${name}, ${phone})`;
  return { id, email, phone } satisfies Person;
}

/** An admin with no business, and a session with a code from now. */
async function newAdmin(email = `admin-${randomUUID()}@admins.test`) {
  const { id } = await person(null, email);
  const deviceId = randomUUID();
  const sessionId = randomUUID();
  await db.admin`
    insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
    values (${deviceId}, ${id}, 'totp', 'verified', now(), now())`;
  await db.admin`insert into platform.admins (user_id) values (${id})`;
  await db.admin`
    insert into auth.sessions (id, user_id, aal, factor_id)
    values (${sessionId}, ${id}, 'aal2', ${deviceId})`;
  await db.admin`
    insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
    values (${randomUUID()}, ${sessionId}, 'totp', now(), now())`;
  const bearer = await tokens.sign(id, { session_id: sessionId, ...codeClaims(new Date()) });
  return { id, email, bearer };
}
type Admin = Awaited<ReturnType<typeof newAdmin>>;

async function join(businessId: string, who: Person, role: "owner" | "tech") {
  const roleId = randomUUID();
  await db.admin`
    insert into identity.roles (id, business_id, key, name)
    values (${roleId}, ${businessId}, ${role}, ${role})`;
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id)
    values (${businessId}, ${who.id}, ${roleId})`;
}

async function newBusiness(name = "Key Pro", ownerEmail?: string) {
  const id = randomUUID();
  await db.admin`
    insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (${id}, ${name}, 'America/Chicago', 35)`;
  const owner = await person("Olive", ownerEmail);
  await join(id, owner, "owner");
  return { id, name, owner };
}

/** What a business used of a feature this UTC month. */
const use = (businessId: string, feature: string, used: number) => db.admin`
  insert into billing.usage (business_id, feature, month, used)
  values (${businessId}, ${feature}, date_trunc('month', now() at time zone 'utc')::date, ${used})`;

const planPath = (businessId: string) => `/v1/admin/businesses/${businessId}/plan`;
const featurePath = (businessId: string, key: string) =>
  `/v1/admin/businesses/${businessId}/features/${key}`;
const toPlan = (plan: string, reason: string, seen = "early_access") => ({
  plan,
  reason,
  seen: { plan: seen },
});

type SearchAnswer = {
  items: AdminBusinessRow[];
  nextCursor: string | null;
  totals: {
    costMicros: number;
    features: { key: string; used: number; businessesOn: number }[];
    nearLimit: { count: number; names: string[] };
  };
};
type Page = { items: AdminChange[]; nextCursor: string | null };

function setup(deps: Partial<AppDeps> = {}) {
  const email = createFakeEmailSender();
  const lines: string[] = [];
  const app = db.app({
    verifyToken: tokens.verifyToken,
    email,
    supportEmail: SUPPORT,
    logger: createLogger("debug", {}, (line) => void lines.push(line)),
    ...deps,
  });
  const send = (admin: Admin, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { authorization: `Bearer ${admin.bearer}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  /** The answer, which must be 200: else the status and body say why. */
  const read = async <T>(admin: Admin, method: string, path: string, body?: unknown) => {
    const response = await send(admin, method, path, body);
    const text = await response.text();
    expect(response.status, `${method} ${path}: ${text}`).toBe(200);
    return JSON.parse(text) as T;
  };
  const refusal = async (admin: Admin, method: string, path: string, body?: unknown) => {
    const response = await send(admin, method, path, body);
    const text = await response.text();
    return {
      answer: `${response.status} ${(JSON.parse(text) as Partial<ApiError>).error?.code}`,
      text,
    };
  };
  /** Runs the outbox until each event was tried once. A write may have started it already. */
  const deliver = () =>
    expect
      .poll(
        async () => {
          await app.outbox.deliverDue();
          const [row] = await db.admin`
          select count(*)::int as untried from platform.outbox
           where name = 'AdminChangeSaved' and state = 'waiting' and last_error is null`;
          return row?.untried;
        },
        { timeout: 10_000 },
      )
      .toBe(0);
  return { app, send, read, refusal, deliver, sent: email.sent, lines };
}

const featureOf = <F extends { key: string }>(business: { features: F[] }, key: string) =>
  business.features.find((feature) => feature.key === key);

describe("the admin routes of billing: permissions (B681)", () => {
  it("Given an admin whose row was removed, when they call with a valid token, then the answer is 404", async () => {
    const admin = await newAdmin();
    const { read, refusal } = setup();
    await read(admin, "GET", "/v1/admin/plans");
    await db.admin`delete from platform.admins where user_id = ${admin.id}`;

    const { answer } = await refusal(admin, "GET", "/v1/admin/plans");

    expect(answer).toBe("404 not_found");
  });

  it("Given any admin answer, when it is read, then of a business's people it holds only the owner's name and email, and no tech, customer, job, address or money", async () => {
    const admin = await newAdmin();
    const { id, owner } = await newBusiness();
    const tech = await person("Timothy Tech");
    await join(id, tech, "tech");
    const customerId = randomUUID();
    const jobId = randomUUID();
    const jobTypeId = randomUUID();
    await db.admin`
      insert into customers.customers (id, business_id, phone, name, last_address)
      values (${customerId}, ${id}, '+15550001234', 'Carla Customer', '77 Hidden St')`;
    await db.admin`
      insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
      values (${jobTypeId}, ${id}, 'car_lockout', 'Lockout', 'car', 30)`;
    await db.admin`
      insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
      values (${jobId}, ${id}, ${customerId}, ${jobTypeId}, '77 Hidden St', ${owner.id})`;
    const { read } = setup();

    const about = [
      await read(admin, "PUT", planPath(id), toPlan("solo", "AB: privacy")),
      await read(admin, "PUT", featurePath(id, "texts"), {
        choice: "on",
        monthLimit: 5,
        endsAt: null,
        reason: "AB: privacy",
        seen: asPlan,
      }),
      await read(admin, "POST", SEARCH, {}),
      await read(admin, "GET", `/v1/admin/businesses/${id}`),
      await read(admin, "GET", CHANGES),
    ].map((answer) => JSON.stringify(answer));
    const plans = JSON.stringify(await read(admin, "GET", "/v1/admin/plans"));

    for (const answer of about.slice(0, 4)) {
      expect(answer).toContain("Olive");
      expect(answer).toContain(owner.email);
    }
    const hidden = [
      ...[tech.id, tech.email, tech.phone, "Timothy", owner.phone],
      ...[customerId, "Carla", "+15550001234", "Hidden St", jobId],
    ];
    for (const answer of [...about, plans])
      expect(hidden.filter((text) => answer.includes(text))).toEqual([]);
    // Only a plan has a price.
    for (const answer of about) expect(answer).not.toMatch(/cents/i);
  });

  it("Given a write with a reason, when it is saved or fails, then the reason is in no log line", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    const { send, deliver, lines } = setup();
    const secret = "zebra-reason";

    const answers = [
      await send(admin, "PUT", planPath(id), toPlan("solo", secret)),
      await send(admin, "PUT", planPath(id), toPlan("team", secret, "pro")),
      await send(admin, "PUT", planPath(id), toPlan("no_such_plan", secret, "solo")),
      await send(admin, "PUT", planPath(id), toPlan("team", secret.repeat(50), "solo")),
    ];
    await deliver();

    expect(answers.map(({ status }) => status)).toEqual([200, 409, 400, 400]);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => line.includes("zebra"))).toEqual([]);
  });
});

describe("the list of businesses (B681)", () => {
  it("Given two businesses, when the list is read, then each has its owner, plan, each feature's use and its cost, the highest cost first, and the pages hold each once", async () => {
    const admin = await newAdmin();
    const small = await newBusiness("Bob Locks");
    const big = await newBusiness("Key Pro");
    // The same cost as `small`: the page must not end between two that are equal and lose one.
    const same = await newBusiness("Cy Keys");
    await use(big.id, "address_search", 2);
    await use(big.id, "emails", 3);
    await use(small.id, "address_search", 1);
    await use(same.id, "address_search", 1);
    const { read } = setup();

    const all = await read<SearchAnswer>(admin, "POST", SEARCH, {});
    const paged: SearchAnswer[] = [];
    let cursor: string | null | undefined;
    do {
      const page: SearchAnswer = await read(admin, "POST", SEARCH, {
        limit: 1,
        ...(cursor ? { cursor } : {}),
      });
      paged.push(page);
      cursor = page.nextCursor;
    } while (cursor && paged.length < 5);

    expect(all.items[0]).toMatchObject({
      id: big.id,
      name: "Key Pro",
      owner: { name: "Olive", email: big.owner.email },
      plan: { key: "early_access", name: "Early access" },
      costMicros: 2 * 40_000 + 3 * 400,
    });
    expect(featureOf(all.items[0] as AdminBusinessRow, "address_search")).toEqual({
      key: "address_search",
      on: true,
      monthLimit: 500,
      used: 2,
    });
    expect(featureOf(all.items[0] as AdminBusinessRow, "emails")).toMatchObject({ used: 3 });
    expect(all.items.map(({ costMicros }) => costMicros)).toEqual([81_200, 40_000, 40_000]);
    expect(all.totals.costMicros).toBe(161_200);
    expect(paged.map(({ items }) => items.length)).toEqual([1, 1, 1]);
    expect(paged.flatMap(({ items }) => items)).toEqual(all.items);
  });

  it("Given part of a name or of the owner's email, also with `%` or `_`, when it is searched, then only those businesses answer and `totals` stays that of all", async () => {
    const admin = await newAdmin();
    const percent = await newBusiness("100% Keys");
    await newBusiness("1000 Keys");
    const line = await newBusiness("Key_Pro");
    await newBusiness("KeyXPro", `other-${randomUUID()}@people.test`);
    const byEmail = await newBusiness("Dee Doors", `dee.${randomUUID()}@doors.test`);
    await use(percent.id, "address_search", 1);
    const { read } = setup();
    const find = async (q: string) => read<SearchAnswer>(admin, "POST", SEARCH, { q });

    const all = await read<SearchAnswer>(admin, "POST", SEARCH, {});
    const found = [
      await find("0%"),
      await find("y_p"),
      await find("DOORS.te"),
      await find("no such name"),
    ];

    expect(all.items).toHaveLength(5);
    expect(found.map(({ items }) => items.map(({ id }) => id))).toEqual([
      [percent.id],
      [line.id],
      [byEmail.id],
      [],
    ]);
    for (const { totals } of found) expect(totals).toEqual(all.totals);
  });

  it("Given a business at 80% of a feature that stops, when the list is read, then `nearLimit` counts it; one with the feature off is not counted", async () => {
    const admin = await newAdmin();
    const near = await newBusiness("Near Keys");
    const under = await newBusiness("Under Keys");
    const off = await newBusiness("Off Keys");
    await use(near.id, "address_search", 400);
    await use(under.id, "address_search", 399);
    await use(off.id, "address_search", 500);
    await db.admin`
      insert into billing.business_features (business_id, feature, kind, is_on, month_limit)
      values (${off.id}, 'address_search', 'stops', false, 500)`;
    const { read } = setup();

    const { totals } = await read<SearchAnswer>(admin, "POST", SEARCH, {});

    expect(totals.nearLimit).toEqual({ count: 1, names: ["Near Keys"] });
    expect(totals.features.find(({ key }) => key === "address_search")).toMatchObject({
      used: 1299,
      businessesOn: 2,
    });
  });
});

describe("one business (B681)", () => {
  it("Given a feature turned off this month, when the business is read, then what it used and cost is still there", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    await use(id, "address_search", 10);
    const { read } = setup();
    await read(admin, "PUT", featurePath(id, "address_search"), {
      ...asPlan,
      choice: "off",
      reason: "AB: off for now",
      seen: asPlan,
    });

    const business = await read<AdminBusiness>(admin, "GET", `/v1/admin/businesses/${id}`);

    expect(featureOf(business, "address_search")).toMatchObject({
      choice: "off",
      on: false,
      plan: { on: true, monthLimit: 500, isSet: true },
      used: 10,
      costMicros: 400_000,
      costMicrosEach: 40_000,
    });
    expect(business.costMicros).toBe(400_000);
  });

  it("Given a business with 11 changes, when it is read, then it has the 10 newest and a cursor to the last one; with 10 there is no cursor", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    const { read } = setup();
    const move = (n: number) => {
      const [to, from] = n % 2 === 1 ? ["solo", "team"] : ["team", "solo"];
      const body = toPlan(to as string, `AB: move ${n}`, n === 1 ? "early_access" : from);
      return read<AdminBusiness>(admin, "PUT", planPath(id), body);
    };
    const reasons = ({ items }: Page) => items.map(({ reason }) => reason);
    const newestFrom = (n: number) => Array.from({ length: 10 }, (_, i) => `AB: move ${n - i}`);

    let ten = await move(1);
    for (let n = 2; n <= 10; n++) ten = await move(n);
    await move(11);
    const { changes } = await read<AdminBusiness>(admin, "GET", `/v1/admin/businesses/${id}`);
    const rest = await read<Page>(
      admin,
      "GET",
      `${CHANGES}?businessId=${id}&cursor=${encodeURIComponent(changes.nextCursor ?? "")}`,
    );

    expect(reasons(ten.changes)).toEqual(newestFrom(10));
    expect(ten.changes.nextCursor).toBeNull();
    expect(reasons(changes)).toEqual(newestFrom(11));
    expect(reasons(rest)).toEqual(["AB: move 1"]);
    expect(rest.nextCursor).toBeNull();
  });

  it("Given two admins, when the second saves what they saw before the first saved, then the answer is 409 `changed_since`; at once, one is saved", async () => {
    const [ada, bea] = [await newAdmin(), await newAdmin()];
    const later = await newBusiness("Later Keys");
    const atOnce = await newBusiness("At Once Keys");
    const { read, refusal, send } = setup();

    await read(ada, "PUT", planPath(later.id), toPlan("solo", "AB: first"));
    const second = await refusal(bea, "PUT", planPath(later.id), toPlan("team", "AB: second"));
    const together = await inOrderAtRow(
      db.admin,
      (tx) => tx`select 1 from billing.business_plans where business_id = ${atOnce.id} for update`,
      [
        () => send(ada, "PUT", planPath(atOnce.id), toPlan("solo", "AB: at once")),
        () => send(bea, "PUT", planPath(atOnce.id), toPlan("team", "AB: at once")),
      ],
    );

    expect(second.answer).toBe("409 changed_since");
    expect(together.map(({ status }) => status)).toEqual([200, 409]);
    const rows = await db.admin`
      select p.plan, (select count(*)::int from billing.admin_changes c
                       where c.business_id = p.business_id) as changes
        from billing.business_plans p where p.business_id in (${later.id}, ${atOnce.id})`;
    expect([...rows]).toEqual([
      { plan: "solo", changes: 1 },
      { plan: "solo", changes: 1 },
    ]);
  });

  // The contract's own rules ("Contract" in the spec), not a line of its acceptance.
  it("Given an unknown plan, a number on a feature only counted, a limit or an end out of range, or a reason too short, when it is sent, then 400 `validation_failed` and the answer never repeats the reason", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    const { refusal } = setup();
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    const on = { choice: "on", monthLimit: 5, endsAt: null, reason: "zebra", seen: asPlan };
    const feature = (key: string, change: object) =>
      refusal(admin, "PUT", featurePath(id, key), { ...on, ...change });

    const answers = [
      await refusal(admin, "PUT", planPath(id), toPlan("no_such_plan", "zebra")),
      await refusal(admin, "PUT", planPath(id), toPlan("solo", " ze ")),
      await feature("photos", {}),
      await feature("texts", { monthLimit: 0 }),
      await feature("texts", { monthLimit: 1_000_001 }),
      await feature("texts", { endsAt: inDays(-1) }),
      await feature("texts", { endsAt: inDays(5 * 366 + 1) }),
    ];

    expect(answers.map(({ answer }) => answer)).toEqual(answers.map(() => "400 validation_failed"));
    expect(answers.filter(({ text }) => text.includes("zebra"))).toEqual([]);
  });
});

describe("the plans (B681)", () => {
  it("Given plans with and without a price, one hidden, when they are read, then each has its name, visible, price, how many open businesses and a line for each feature", async () => {
    const admin = await newAdmin();
    const { read } = setup();
    await newBusiness("One Keys");
    await newBusiness("Two Keys");
    const onPro = await newBusiness("Pro Keys");
    const closed = await newBusiness("Closed Keys");
    await db.admin`
      update billing.business_plans set plan = 'pro' where business_id in (${onPro.id}, ${closed.id})`;
    await db.admin`update identity.businesses set deleted_at = now() where id = ${closed.id}`;
    await db.admin`update billing.plans set visible = false, price_cents = 9900 where key = 'pro'`;
    await db.admin`update billing.plans set visible = true, price_cents = null where key <> 'pro'`;
    // One on, one off by its own line, and two the plan says nothing about.
    await db.admin`
      insert into billing.plan_features (plan, feature, kind, is_on, month_limit) values
        ('pro', 'texts', 'stops', true, 200), ('pro', 'photos', 'counts', false, null)`;

    const { plans } = await read<{ plans: AdminPlan[] }>(admin, "GET", "/v1/admin/plans");

    const line = (
      key: string,
      kind: string,
      on: boolean,
      monthLimit: number | null,
      isSet = true,
    ) => ({
      ...{ key, kind, on, monthLimit, isSet },
    });
    const nothing = [
      line("address_search", "stops", false, null, false),
      line("emails", "counts", false, null, false),
      line("photos", "counts", false, null, false),
      line("texts", "stops", false, null, false),
    ];
    const shown = { visible: true, priceCents: null };
    expect(plans).toEqual([
      {
        ...{ key: "early_access", name: "Early access", ...shown, businesses: 2 },
        features: [
          line("address_search", "stops", true, 500),
          line("emails", "counts", true, null),
          line("photos", "counts", true, null),
          line("texts", "stops", false, null),
        ],
      },
      { key: "solo", name: "Solo", ...shown, businesses: 0, features: nothing },
      { key: "team", name: "Team", ...shown, businesses: 0, features: nothing },
      {
        ...{ key: "pro", name: "Pro", visible: false, priceCents: 9900, businesses: 1 },
        features: [
          nothing[0],
          nothing[1],
          line("photos", "counts", false, null),
          line("texts", "stops", true, 200),
        ],
      },
    ]);
  });
});

describe("History (B681)", () => {
  it("Given changes by an admin, by hand, for one business and for everyone, when History is read, then each says who, when, what, before, after and why, newest first", async () => {
    const admin = await newAdmin();
    const { id, name } = await newBusiness();
    const { read } = setup();
    const startedAt = Date.now();
    await read(admin, "PUT", planPath(id), toPlan("team", "AB: one"));
    await read(admin, "PUT", featurePath(id, "texts"), {
      choice: "on",
      monthLimit: 50,
      endsAt: "2030-01-01T00:00:00.000Z",
      reason: "AB: two",
      seen: asPlan,
    });
    await db.admin`select billing.set_feature('address_search', 'AB: three', paused => true)`;

    const all = await read<Page>(admin, "GET", `${CHANGES}?limit=3`);
    const ofOne = await read<Page>(admin, "GET", `${CHANGES}?businessId=${id}`);
    const first = await read<Page>(admin, "GET", `${CHANGES}?limit=2`);
    const next = await read<Page>(
      admin,
      "GET",
      `${CHANGES}?limit=1&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
    );

    const by = { id: admin.id, email: admin.email };
    const off = { choice: "plan", on: false, monthLimit: null, endsAt: null };
    expect(all.items).toMatchObject([
      {
        by: null,
        business: null,
        reason: "AB: three",
        change: {
          kind: "switch",
          feature: "address_search",
          before: { paused: false, dayLimit: 2000 },
          after: { paused: true, dayLimit: 2000 },
        },
      },
      {
        by,
        business: { id, name },
        reason: "AB: two",
        change: {
          kind: "business_feature",
          feature: "texts",
          before: off,
          after: { choice: "on", on: true, monthLimit: 50, endsAt: "2030-01-01T00:00:00.000Z" },
        },
      },
      {
        by,
        business: { id, name },
        reason: "AB: one",
        change: {
          kind: "business_plan",
          before: { plan: "early_access" },
          after: { plan: "team" },
        },
      },
    ]);
    for (const { at } of all.items) {
      // A second of room: the clocks of the test and of the database may differ a bit.
      expect(new Date(at).getTime()).toBeGreaterThan(startedAt - 1000);
      expect(new Date(at).getTime()).toBeLessThan(Date.now() + 1000);
    }
    expect(ofOne.items).toEqual(all.items.slice(1));
    expect([...first.items, ...next.items]).toEqual(all.items);
  });

  it("Given a change this API can't read, when History is read, then the row is there with `change` null and the rest works", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    const { read } = setup();
    await read(admin, "PUT", planPath(id), toPlan("solo", "AB: known"));
    await db.admin`
      insert into billing.admin_changes (business_id, what, before, after, reason) values
        (${id}, 'hologram.size', '{"x": 1}', '{"x": 2}', 'AB: from later'),
        (${id}, 'business.plan', '{"y": 1}', '{"y": 2}', 'AB: other shape')`;

    const { items } = await read<Page>(admin, "GET", `${CHANGES}?businessId=${id}`);

    const kinds = Object.fromEntries(items.map(({ reason, change }) => [reason, change?.kind]));
    expect(items).toHaveLength(3);
    expect(items.filter(({ change }) => change === null)).toHaveLength(2);
    expect(kinds["AB: known"]).toBe("business_plan");
  });
});

describe("a change and its events are one transaction (B681)", () => {
  /** One write of each kind, that would be saved. */
  const writes = (id: string) => [
    { path: planPath(id), body: toPlan("solo", "AB: one transaction") },
    {
      path: featurePath(id, "texts"),
      body: {
        choice: "on",
        monthLimit: 5,
        endsAt: null,
        reason: "AB: one transaction",
        seen: asPlan,
      },
    },
  ];
  const kept = async (id: string) => {
    const [row] = await db.admin`
      select (select plan from billing.business_plans where business_id = ${id}) as plan,
             (select count(*)::int from billing.business_features where business_id = ${id}) as own,
             (select count(*)::int from billing.admin_changes where business_id = ${id}) as changes,
             (select count(*)::int from platform.outbox
               where business_id = ${id} and name = 'AdminChangeSaved') as events`;
    return row;
  };

  // `outbox`: the event itself fails, after the write and its history row. `admin_changes` at the
  // commit: all of it was written, then it fails.
  it.each([
    { table: "platform.outbox", when: "initially immediate" },
    { table: "billing.admin_changes", when: "initially deferred" },
  ])(
    "Given a write that fails after its rows were written ($table, $when), when it is sent, then neither the change, its history nor an event is there",
    async ({ table, when }) => {
      const admin = await newAdmin();
      const { id } = await newBusiness();
      const { send, read } = setup();
      await db.admin.unsafe(`
        create function public.b681_fail() returns trigger language plpgsql as $$
        begin raise exception 'b681 test failure'; end $$;
        create constraint trigger b681_fail after insert on ${table}
          deferrable ${when} for each row execute function public.b681_fail()`);
      const failed: number[] = [];
      try {
        for (const { path, body } of writes(id))
          failed.push((await send(admin, "PUT", path, body)).status);
      } finally {
        await db.admin.unsafe("drop function public.b681_fail() cascade");
      }
      const after = await kept(id);
      // The same writes are fine without the failure, so it is the failure that undid them.
      for (const { path, body } of writes(id)) await read(admin, "PUT", path, body);

      expect(failed).toEqual([500, 500]);
      expect(after).toEqual({ plan: "early_access", own: 0, changes: 0, events: 0 });
      expect(await kept(id)).toEqual({ plan: "solo", own: 1, changes: 2, events: 2 });
    },
  );
});

describe("the email of a change (B681)", () => {
  it("Given a write, when the outbox delivers it, then every admin gets one email with who, when, the business and what it is now, without the reason", async () => {
    const [ada, bea] = [await newAdmin(), await newAdmin()];
    const { id } = await newBusiness("Key Pro Email");
    const { read, deliver, sent } = setup();
    await read(ada, "PUT", planPath(id), toPlan("solo", "zebra reason"));

    await deliver();

    const [change] = await db.admin`
      select id, to_char(changed_at at time zone 'utc', 'YYYY-MM-DD') as day
        from billing.admin_changes where business_id = ${id}`;
    expect(sent.map(({ to }) => to).sort()).toEqual([ada.email, bea.email].sort());
    expect(sent.map(({ idempotencyKey }) => idempotencyKey).sort()).toEqual(
      [ada, bea].map((admin) => `admin-change-${change?.id}-${admin.id}`).sort(),
    );
    for (const { subject, text } of sent) {
      const email = `${subject}\n${text}`;
      expect(email).toContain(ada.email);
      expect(email).toContain(change?.day);
      expect(email).toContain("Key Pro Email");
      expect(email).toMatch(/solo/i);
      expect(email).not.toContain("zebra");
    }
  });

  it("Given an admin whose row was removed or whose login is banned, when it is delivered, then they get none", async () => {
    const [ada, removed, banned] = [await newAdmin(), await newAdmin(), await newAdmin()];
    const { id } = await newBusiness();
    // Saved with a sender that is down, so the events still wait when the two are shut out.
    const down = setup({ email: { send: () => Promise.reject(new Error("down")) } });
    await down.read(ada, "PUT", planPath(id), toPlan("solo", "AB: shut out"));
    await down.deliver();
    await db.admin`delete from platform.admins where user_id = ${removed.id}`;
    await db.admin`
      update auth.users set banned_until = now() + interval '1 day' where id = ${banned.id}`;
    await db.admin`
      update platform.outbox set next_try_at = now(), last_error = null
       where name = 'AdminChangeSaved'`;
    const { deliver, sent } = setup();

    await deliver();

    expect(sent.map(({ to }) => to)).toEqual([ada.email]);
  });

  it("Given the provider is down, when it is delivered, then the outbox tries again; the change itself is saved and stays", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    const { read, deliver } = setup({
      email: {
        send: () =>
          Promise.reject(
            Object.assign(new Error("Email provider call failed"), { reason: "unavailable" }),
          ),
      },
    });
    await read(admin, "PUT", planPath(id), toPlan("solo", "AB: provider down"));

    await deliver();

    const events = await db.admin`
      select state, attempts, next_try_at > now() as later
        from platform.outbox where name = 'AdminChangeSaved'`;
    const business = await read<AdminBusiness>(admin, "GET", `/v1/admin/businesses/${id}`);
    expect([...events]).toEqual([{ state: "waiting", attempts: 1, later: true }]);
    expect(business.plan.key).toBe("solo");
    expect(business.changes.items.map(({ reason }) => reason)).toEqual(["AB: provider down"]);
  });
});

describe("the old address of an admin (B853)", () => {
  it("Given an admin who changed their login email, when they save a change, then each admin and the old address get one email", async () => {
    const [ada, bea] = [await newAdmin(), await newAdmin()];
    const { id } = await newBusiness("Key Pro Old");
    const newEmail = `new-${randomUUID()}@admins.test`;
    await db.admin`update identity.user_logins set email = ${newEmail} where user_id = ${ada.id}`;
    const { read, deliver, sent } = setup();
    await read(ada, "PUT", planPath(id), toPlan("solo", "AB: old address"));

    await deliver();

    const textTo = (address: string) => sent.find(({ to }) => to === address)?.text;
    expect(sent.map(({ to }) => to).sort()).toEqual([newEmail, ada.email, bea.email].sort());
    expect(textTo(bea.email)).toContain(`Changed by: ${newEmail} (was ${ada.email} until `);
    expect(textTo(bea.email)).toContain(`Admin id: ${ada.id}`);
    expect(textTo(ada.email)).toContain(ada.id);
    expect(textTo(ada.email)).not.toContain(newEmail);
    expect(textTo(ada.email)).not.toContain("Key Pro Old");
  });
});

describe("plans and switches (B848)", () => {
  /** The seeded plans and switches: these tests change what is for everyone. */
  const restore = async () => {
    await db.admin`delete from billing.usage_days`;
    await db.admin`delete from billing.plan_features`;
    await db.admin`delete from billing.features where key = 'hologram'`;
    await db.admin`
      insert into billing.plan_features (plan, feature, kind, is_on, month_limit) values
        ('early_access', 'address_search', 'stops', true, 500),
        ('early_access', 'texts', 'stops', false, null),
        ('early_access', 'emails', 'counts', true, null),
        ('early_access', 'photos', 'counts', true, null)`;
    await db.admin`update billing.plans set visible = false, price_cents = null`;
    await db.admin`
      update billing.features set paused_since = null,
             day_limit = case key when 'address_search' then 2000 when 'texts' then 1000 end`;
  };
  beforeEach(restore);
  afterEach(restore);

  const PLANS = "/v1/admin/plans";
  const FEATURES = "/v1/admin/features";
  type Plans = { plans: AdminPlan[] };
  type Switches = { newDayAt: string; features: AdminSwitch[] };
  type Read = ReturnType<typeof setup>["read"];

  /** A plan as the admin sees it now, in the shape of the body and of `seen`. */
  const seenPlan = async (read: Read, admin: Admin, key: string) => {
    const { plans } = await read<Plans>(admin, "GET", PLANS);
    const plan = plans.find((one) => one.key === key);
    if (!plan) throw new Error(`no plan ${key}`);
    const { name, visible, priceCents } = plan;
    const features = plan.features.map(({ key, on, monthLimit }) => ({ key, on, monthLimit }));
    return { name, visible, priceCents, features };
  };
  type Seen = Awaited<ReturnType<typeof seenPlan>>;
  const planBody = (seen: Seen, wish: Partial<Seen>, reason: string) => ({
    ...seen,
    ...wish,
    reason,
    seen,
  });
  const withLine = (seen: Seen, key: string, on: boolean, monthLimit: number | null = null) =>
    seen.features.map((line) => (line.key === key ? { key: line.key, on, monthLimit } : line));
  const switchBody = (
    seen: { paused: boolean; dayLimit: number | null },
    wish: { paused?: boolean; dayLimit?: number | null },
    reason: string,
  ) => ({ ...seen, ...wish, reason, seen });
  const texts = { paused: false, dayLimit: 1000 };
  const saved = async () => {
    const [row] = await db.admin`
      select (select count(*)::int from billing.admin_changes) as changes,
             (select jsonb_agg(to_jsonb(p) order by p.key) from billing.plans p) as plans,
             (select jsonb_agg(to_jsonb(l) order by l.plan, l.feature)
                from billing.plan_features l) as lines,
             (select jsonb_agg(to_jsonb(f) order by f.key) from billing.features f) as features`;
    return row;
  };

  it("Given a plan is saved, when it answers, then it holds every plan as `listAdminPlans` would; an unknown plan is 404", async () => {
    const admin = await newAdmin();
    await newBusiness();
    const { read, refusal } = setup();
    const seen = await seenPlan(read, admin, "solo");
    const wish = {
      name: "Solo plus",
      visible: true,
      priceCents: 4900,
      features: withLine(seen, "texts", true, 50),
    };
    const body = planBody(seen, wish, "AB: new solo");

    const answer = await read<Plans>(admin, "PUT", `${PLANS}/solo`, body);
    const unknown = await refusal(admin, "PUT", `${PLANS}/no_such_plan`, body);

    expect(answer).toEqual(await read<Plans>(admin, "GET", PLANS));
    expect(answer.plans).toHaveLength(4);
    expect(await seenPlan(read, admin, "solo")).toEqual(wish);
    expect(unknown.answer).toBe("404 not_found");
  });

  it('Given each wrong input of "Contract" above, when it is sent, then 400 `validation_failed` names the field and nothing is saved', async () => {
    const admin = await newAdmin();
    const { read, refusal } = setup();
    const seen = await seenPlan(read, admin, "solo");
    const before = await saved();
    const plan = (wish: object) =>
      refusal(admin, "PUT", `${PLANS}/solo`, { ...planBody(seen, {}, "zebra"), ...wish });
    const flip = (key: string, seenSwitch: typeof texts | object, wish: object) =>
      refusal(admin, "PUT", `${FEATURES}/${key}`, {
        ...seenSwitch,
        ...wish,
        reason: "zebra",
        seen: seenSwitch,
      });
    const counted = { paused: false, dayLimit: null };
    const [first, ...rest] = seen.features;
    const photosAt = seen.features.findIndex(({ key }) => key === "photos");
    const photosLimit = new RegExp(`^features\\.${photosAt}\\.monthLimit$`);

    const answers = [
      [await plan({ features: rest }), /features/],
      [await plan({ features: [first, first, ...rest.slice(1)] }), /features/],
      [await plan({ features: withLine(seen, "texts", false, 5) }), /monthLimit/],
      [await plan({ features: withLine(seen, "texts", true, 0) }), /monthLimit/],
      [await plan({ features: withLine(seen, "texts", true, 1_000_001) }), /monthLimit/],
      [await plan({ features: withLine(seen, "photos", true, 10) }), photosLimit],
      [await plan({ name: "   " }), /name/],
      [await plan({ name: "x".repeat(41) }), /name/],
      [await plan({ priceCents: 1_000_001 }), /priceCents/],
      [await flip("photos", counted, { dayLimit: 5 }), /dayLimit/],
      [await flip("texts", texts, { dayLimit: null }), /dayLimit/],
      [await flip("texts", texts, { dayLimit: 20_001 }), /dayLimit/],
    ] as const;

    for (const [{ answer, text }, field] of answers) {
      expect(answer, text).toBe("400 validation_failed");
      const paths = (JSON.parse(text) as ApiError).error.details?.map(({ path }) => path);
      expect(paths?.join(" "), text).toMatch(field);
      expect(text).not.toContain("zebra");
    }
    expect(await saved()).toEqual(before);
  });

  it("Given a feature that stops is turned on with no limit, when the plan is saved, then 409 `limit_needed` and nothing is saved", async () => {
    const admin = await newAdmin();
    const { read, refusal } = setup();
    const seen = await seenPlan(read, admin, "solo");
    const before = await saved();
    const features = withLine(seen, "texts", true, null);

    const { answer } = await refusal(
      admin,
      "PUT",
      `${PLANS}/solo`,
      planBody(seen, { features }, "AB: no limit"),
    );

    expect(answer).toBe("409 limit_needed");
    expect(await saved()).toEqual(before);
  });

  it("Given a number over 20,000 set by hand, when the feature is paused with that number unchanged, then it is paused", async () => {
    const admin = await newAdmin();
    const { read } = setup();
    await db.admin`update billing.features set day_limit = 25000 where key = 'texts'`;
    const seen = { paused: false, dayLimit: 25_000 };

    const { features } = await read<Switches>(
      admin,
      "PUT",
      `${FEATURES}/texts`,
      switchBody(seen, { paused: true }, "AB: pause a high one"),
    );

    expect(featureOf({ features }, "texts")).toMatchObject({
      dayLimit: 25_000,
      pausedSince: expect.stringMatching(/Z$/),
    });
  });

  it("Given features with a pause, a full day, use today and no use, when the switches are read, then each says so, and `newDayAt` is the next midnight UTC", async () => {
    const admin = await newAdmin();
    const { id } = await newBusiness();
    const { read } = setup();
    await db.admin`update billing.features set day_limit = 1 where key = 'address_search'`;
    await db.admin`select billing.take(${id}, 'address_search', 'b848-1', 1)`;
    await db.admin`select billing.take(${id}, 'address_search', 'b848-2', 1)`;
    await db.admin`select billing.take(${id}, 'emails', 'b848-3', 1)`;
    const startedAt = Date.now();
    await read(admin, "PUT", `${FEATURES}/texts`, switchBody(texts, { paused: true }, "AB: pause"));

    const { newDayAt, features } = await read<Switches>(admin, "GET", FEATURES);

    const midnight = new Date();
    midnight.setUTCHours(24, 0, 0, 0);
    expect(newDayAt).toBe(midnight.toISOString());
    const none = { pausedSince: null, fullSince: null, usedToday: 0 };
    const at = expect.stringMatching(/Z$/);
    expect(features).toEqual([
      {
        ...{ key: "address_search", kind: "stops", costMicrosEach: 40_000, dayLimit: 1 },
        ...{ pausedSince: null, usedToday: 1, fullSince: at },
      },
      {
        ...{ key: "emails", kind: "counts", costMicrosEach: 400, dayLimit: null },
        ...{ ...none, usedToday: 1 },
      },
      { key: "photos", kind: "counts", costMicrosEach: 0, dayLimit: null, ...none },
      {
        ...{ key: "texts", kind: "stops", costMicrosEach: 13_000, dayLimit: 1000 },
        ...{ ...none, pausedSince: at },
      },
    ]);
    const paused = new Date(featureOf({ features }, "texts")?.pausedSince ?? 0).getTime();
    expect(paused).toBeGreaterThan(startedAt - 1000);
  });

  it("Given two admins, when both save the same plan or switch at once, then one is saved and the other gets 409 `changed_since`", async () => {
    const [ada, bea] = [await newAdmin(), await newAdmin()];
    const { read, send } = setup();
    const seen = await seenPlan(read, ada, "solo");
    const price = (priceCents: number) => planBody(seen, { priceCents }, "AB: at once plan");
    const number = (dayLimit: number) => switchBody(texts, { dayLimit }, "AB: at once switch");

    const plan = await inOrderAtRow(
      db.admin,
      (tx) => tx`select 1 from billing.plans where key = 'solo' for update`,
      [
        () => send(ada, "PUT", `${PLANS}/solo`, price(100)),
        () => send(bea, "PUT", `${PLANS}/solo`, price(200)),
      ],
    );
    const flip = await inOrderAtRow(
      db.admin,
      (tx) => tx`select 1 from billing.features where key = 'texts' for update`,
      [
        () => send(ada, "PUT", `${FEATURES}/texts`, number(1100)),
        () => send(bea, "PUT", `${FEATURES}/texts`, number(1200)),
      ],
    );

    expect(plan.map(({ status }) => status)).toEqual([200, 409]);
    expect(flip.map(({ status }) => status)).toEqual([200, 409]);
    for (const response of [...plan.slice(1), ...flip.slice(1)])
      expect(((await response.json()) as ApiError).error.code).toBe("changed_since");
    expect((await seenPlan(read, ada, "solo")).priceCents).toBe(100);
    const { features } = await read<Switches>(ada, "GET", FEATURES);
    expect(featureOf({ features }, "texts")?.dayLimit).toBe(1100);
  });

  it("Given a plan and a switch were changed, when History is read, then each has `change` with before and after, `business` null, also when the plan has a line this API doesn't know", async () => {
    const admin = await newAdmin();
    await newBusiness();
    const { read } = setup();
    await db.admin`
      insert into billing.features (key, kind, cost_micros) values ('hologram', 'counts', 0)`;
    await db.admin`
      insert into billing.plan_features (plan, feature, kind, is_on)
      values ('early_access', 'hologram', 'counts', true)`;
    const seen = await seenPlan(read, admin, "early_access");
    const features = withLine(seen, "address_search", true, 800);
    await read(
      admin,
      "PUT",
      `${PLANS}/early_access`,
      planBody(seen, { features }, "AB: history plan"),
    );
    await read(
      admin,
      "PUT",
      `${FEATURES}/texts`,
      switchBody(texts, { paused: true }, "AB: history switch"),
    );

    const { items } = await read<Page>(admin, "GET", `${CHANGES}?limit=2`);

    const by = { id: admin.id, email: admin.email };
    const { name, visible, priceCents } = seen;
    const value = { name, visible, priceCents };
    expect(items).toMatchObject([
      {
        by,
        business: null,
        reason: "AB: history switch",
        change: {
          kind: "switch",
          feature: "texts",
          before: texts,
          after: { paused: true, dayLimit: 1000 },
        },
      },
      {
        by,
        business: null,
        reason: "AB: history plan",
        change: {
          kind: "plan",
          plan: "early_access",
          before: { ...value, features: seen.features },
          after: { ...value, features },
        },
      },
    ]);
  });

  it("Given a write of part 2, when it is saved or fails, then the reason is in no log line, and no answer holds a person or a business", async () => {
    const admin = await newAdmin();
    const { id, owner } = await newBusiness("Hidden Keys");
    const { read, send, deliver, lines } = setup();
    const secret = "zebra-reason";
    const seen = await seenPlan(read, admin, "early_access");
    const plan = planBody(seen, { priceCents: 100 }, secret);
    const flip = switchBody(texts, { paused: true }, secret);

    const responses = [
      await send(admin, "PUT", `${PLANS}/early_access`, plan),
      await send(admin, "PUT", `${PLANS}/early_access`, { ...plan, priceCents: 200 }),
      await send(admin, "PUT", `${PLANS}/early_access`, { ...plan, reason: secret.repeat(50) }),
      await send(admin, "PUT", `${FEATURES}/texts`, flip),
      await send(admin, "PUT", `${FEATURES}/texts`, { ...flip, paused: false, dayLimit: 5 }),
      await send(admin, "GET", FEATURES),
    ];
    const answers = await Promise.all(responses.map((response) => response.text()));
    await deliver();

    expect(responses.map(({ status }) => status)).toEqual([200, 409, 400, 200, 409, 200]);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => line.includes("zebra"))).toEqual([]);
    const hidden = [id, owner.id, owner.email, owner.phone, "Olive", "Hidden Keys", "zebra"];
    for (const answer of answers)
      expect(hidden.filter((text) => answer.includes(text))).toEqual([]);
  });

  it("Given a plan was changed and a feature's day got full, when the real outbox delivers both, then each admin gets each email, and none names the business that carried it", async () => {
    const [ada, bea] = [await newAdmin(), await newAdmin()];
    const { id } = await newBusiness("Hidden Keys");
    await db.admin`delete from platform.outbox where name = 'PaidFeatureDayFull'`;
    const { read, app, deliver, sent } = setup();
    const seen = await seenPlan(read, ada, "solo");
    await read(ada, "PUT", `${PLANS}/solo`, planBody(seen, { priceCents: 4900 }, "AB: wiring"));
    await db.admin`update billing.features set day_limit = 1 where key = 'address_search'`;
    await db.admin`select billing.take(${id}, 'address_search', 'b848-w1', 1)`;
    await db.admin`select billing.take(${id}, 'address_search', 'b848-w2', 1)`;

    await deliver();
    await expect
      .poll(async () => {
        await app.outbox.deliverDue();
        return sent.length;
      })
      .toBe(4);

    const about = (words: string) => sent.filter(({ subject }) => subject.includes(words));
    const both = [ada.email, bea.email].sort();
    for (const words of ["every business, the plan solo changed", "Address search is paused"])
      expect(
        about(words)
          .map(({ to }) => to)
          .sort(),
      ).toEqual(both);
    expect(about("the plan solo")[0]?.text).toContain("it costs $49.00 a month");
    expect(JSON.stringify(sent)).not.toMatch(/Hidden Keys|AB: wiring/);
  });
});
