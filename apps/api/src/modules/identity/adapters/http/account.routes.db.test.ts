// Spec: agent-os/specs/2026-12-22-1600-delete-account-race (acceptance, all lines) and
// 2026-12-22-1801-first-business-lock (B363, the describe on a person with no user row), and
// 2026-12-22-1804-delete-account-code (B391, the describes on the emailed code), and
// 2026-12-22-2104-email-code-caps (B411, the describe on code limits per purpose).
// Races run on two connections in forced order: the gate holds the row the first call runs into
// (the person's identity.users row; auth.users or identity.permissions when there is none yet).
import { createHmac, randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import {
  expectNoCrash,
  inOrderAtRow,
  inOrderAtUserRow,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

// Every test starts with no codes sent, so the hour and day limits never add up across tests.
afterEach(async () => {
  await db.admin`delete from identity.email_codes`;
  await db.admin`delete from identity.email_verify_attempts`;
});

afterAll(async () => {
  await db?.stop();
});

const IP = "10.39.1.1";
const LIMITS_SECRET = "db-test-limits-hmac-secret-0123456789abcdef";
const hmac = (kind: string, value: string) =>
  createHmac("sha256", LIMITS_SECRET).update(`${kind}:${value}`).digest("hex");
/** A 6-digit code that is surely not this one. */
const notThe = (code: string) => (code === "111111" ? "222222" : "111111");

let phoneCount = 0;
const nextPhone = () => `+1512557${String(3560 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (
  app: App,
  bearer: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": IP,
      authorization: `Bearer ${bearer}`,
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

interface Person {
  userId: string;
  phone: string;
  bearer: string;
  email: string;
  /** Own pool, so the person's calls never queue behind another's connection. */
  app: App;
  sent: ReturnType<typeof createFakeEmailSender>["sent"];
}

/** The person's own app: own pool, own inbox. */
function appOf() {
  const email = createFakeEmailSender();
  const app = db.app({
    db: db.openDb(2),
    email,
    trustedProxyCount: 1,
    limitsHmacSecret: LIMITS_SECRET,
  });
  return { app, sent: email.sent };
}

/** An account with a login email and no business. */
async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const email = `person-${userId}@example.com`;
  await db.admin`insert into identity.user_logins (user_id, email) values (${userId}, ${email})`;
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, email, bearer, ...appOf() };
}

/** A login with a verified phone and no `identity.users` row yet (B363). */
async function personWithNoUserRow(): Promise<Person> {
  const phone = nextPhone();
  const userId = randomUUID();
  await db.admin`
    insert into auth.users (id, phone, phone_confirmed_at)
    values (${userId}, ${phone.replace("+", "")}, now())`;
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, email: "", bearer, ...appOf() };
}

/** One user row, marked deleted, with nothing personal left on it or on the login. */
async function expectErased(who: Person) {
  const rows = await db.admin`
    select u.deleted_at is not null as deleted, u.phone, u.name, u.username, a.phone as login_phone
    from identity.users u join auth.users a on a.id = u.id
    where u.id = ${who.userId}`;
  expect(rows).toEqual([
    { deleted: true, phone: null, name: null, username: null, login_phone: null },
  ]);
}

type Calls = Parameters<typeof inOrderAtRow>[2];

/** Stops the first call (a delete) after it made the user row: it then clears the login's phone. */
const inOrderAtLoginRow = (who: Person, calls: Calls) =>
  inOrderAtRow(
    db.admin,
    // No key update: the user row's foreign key to the login must still get through.
    (tx) => tx`select 1 from auth.users where id = ${who.userId} for no key update`,
    calls,
  );

/** Stops the first call (a create) after it made the user row: the owner role points at these. */
const inOrderAtPermissions = (calls: Calls) =>
  inOrderAtRow(db.admin, (tx) => tx`select 1 from identity.permissions for update`, calls);

/** Bright Home, made by its owner through the API. */
async function brightHome() {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Bright Home",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const bearer = (await db.tokenFor(owner.userId)).bearer;
  return { businessId, owner: { ...owner, bearer } };
}

type Shop = Awaited<ReturnType<typeof brightHome>>;

/** An open invite to Bright Home on the person's own phone; gives its token. */
async function inviteOf(shop: Shop, invited: Person) {
  const invite = await post(shop.owner.app, shop.owner.bearer, "/v1/invites", {
    businessId: shop.businessId,
    phone: invited.phone,
    name: "Dani",
  });
  expect(invite.status, await invite.clone().text()).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  return token;
}

const join = (who: Person, token: string) => () =>
  post(who.app, who.bearer, "/v1/invites/join", { token });

/** Asks for an account deletion code and gives it, as read in the email. */
async function codeFor(who: Person) {
  const asked = await post(who.app, who.bearer, "/v1/me/delete/codes");
  expect(asked.status, await asked.clone().text()).toBe(202);
  return who.sent.at(-1)?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code sent";
}

const removeWith = (who: Person, code: string) => () =>
  post(who.app, who.bearer, "/v1/me/delete", { code });

/** A delete ready to send: the code is asked for now, before any race starts. */
const remove = async (who: Person) => removeWith(who, await codeFor(who));

/**
 * The delete function as the API runs it after a right code. A person with no user row has no
 * login email either, so the route refuses them (B391) and only the function shows the B363 locks.
 */
const removeByFunction = (who: Person) => {
  const own = db.openDb(1);
  return async () => {
    const [row] = await own.asCaller(who.userId, (query) =>
      query<{ answer: { outcome: string; deleted_at: string; closed_business_ids: string[] } }>(
        "select identity.delete_my_account(true) as answer",
      ),
    );
    if (row?.answer.outcome !== "deleted") return Response.json(row?.answer, { status: 409 });
    return Response.json({
      deletedAt: new Date(row.answer.deleted_at).toISOString(),
      closedBusinessIds: row.answer.closed_business_ids,
    });
  };
};

const create = (who: Person, businessId: string) => () =>
  post(who.app, who.bearer, "/v1/businesses", {
    id: businessId,
    name: "Avi Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });

async function membershipsOf(userId: string, businessId: string) {
  return db.admin`
    select active, deleted_at is not null as ended from identity.memberships
     where user_id = ${userId} and business_id = ${businessId}`;
}

describe("Join by invite and delete at the same time", () => {
  it("Given Dani deletes her account and joins Bright Home by invite at the same time, when the delete gets her user row first, then the join gets 404 invite_not_found, she has no membership in Bright Home and the invite is not used by her", async () => {
    const shop = await brightHome();
    const dani = await person();
    const token = await inviteOf(shop, dani);
    const deleteDani = await remove(dani);

    const [deleted, joined] = await inOrderAtUserRow(db.admin, dani.userId, [
      deleteDani,
      join(dani, token),
    ]);

    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    expect(joined?.status, await joined?.clone().text()).toBe(404);
    expect(await codeOf(joined as Response)).toBe("invite_not_found");
    expect(await membershipsOf(dani.userId, shop.businessId)).toEqual([]);
    const used = await db.admin`
      select count(*)::int as n from identity.invites
       where business_id = ${shop.businessId} and used_by = ${dani.userId}`;
    expect(used).toEqual([{ n: 0 }]);
  });

  it("Given Dani deletes her account and joins Bright Home by invite at the same time, when the join gets her user row first, then the join answers joined and the delete gets 200, and her Bright Home membership is ended with an account.delete audit row there", async () => {
    const shop = await brightHome();
    const dani = await person();
    const token = await inviteOf(shop, dani);
    const deleteDani = await remove(dani);

    const [joined, deleted] = await inOrderAtUserRow(db.admin, dani.userId, [
      join(dani, token),
      deleteDani,
    ]);

    expect(joined?.status, await joined?.clone().text()).toBe(200);
    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    const memberships = await membershipsOf(dani.userId, shop.businessId);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.ended).toBe(true);
    const audit = await db.admin`
      select count(*)::int as n from audit.log
       where business_id = ${shop.businessId} and actor_user_id = ${dani.userId}
         and action = 'account.delete'`;
    expect(audit).toEqual([{ n: 1 }]);
  });

  it.each([
    ["the delete", true],
    ["the join", false],
  ])(
    "Given Dani deletes her account and joins by an invite to her own phone at the same time, when either call gets her user row first (%s), then no answer is a 500 (no deadlock)",
    async (_first, deleteFirst) => {
      const shop = await brightHome();
      const dani = await person();
      const token = await inviteOf(shop, dani);
      const deleteDani = await remove(dani);
      const calls = deleteFirst ? [deleteDani, join(dani, token)] : [join(dani, token), deleteDani];

      const answers = await inOrderAtUserRow(db.admin, dani.userId, calls);

      await expectNoCrash(answers);
    },
  );
});

describe("Create a business and delete at the same time", () => {
  it("Given Avi deletes his account and creates a business at the same time, when the delete gets his user row first, then the create gets 409 phone_not_verified and no business or membership is made", async () => {
    const avi = await person();
    const businessId = randomUUID();
    const deleteAvi = await remove(avi);

    const [deleted, created] = await inOrderAtUserRow(db.admin, avi.userId, [
      deleteAvi,
      create(avi, businessId),
    ]);

    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    expect(created?.status, await created?.clone().text()).toBe(409);
    expect(await codeOf(created as Response)).toBe("phone_not_verified");
    expect(await db.admin`select id from identity.businesses where id = ${businessId}`).toEqual([]);
    expect(
      await db.admin`select id from identity.memberships where user_id = ${avi.userId}`,
    ).toEqual([]);
  });

  it("Given Avi deletes his account and creates a business at the same time, when the create gets his user row first, then the create answers created and the delete gets 200 with that business in closedBusinessIds, the business is closed and his membership there is ended", async () => {
    const avi = await person();
    const businessId = randomUUID();
    const deleteAvi = await remove(avi);

    const [created, deleted] = await inOrderAtUserRow(db.admin, avi.userId, [
      create(avi, businessId),
      deleteAvi,
    ]);

    expect(created?.status, await created?.clone().text()).toBe(201);
    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    const answer = (await (deleted as Response).json()) as { closedBusinessIds: string[] };
    expect(answer.closedBusinessIds).toEqual([businessId]);
    const [business] = await db.admin`
      select deleted_at is not null as closed from identity.businesses where id = ${businessId}`;
    expect(business?.closed).toBe(true);
    const memberships = await membershipsOf(avi.userId, businessId);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.ended).toBe(true);
  });
});

describe("A person with no user row yet", () => {
  it("Given Noa creates her first business and deletes her account at the same time, when the create comes first, then the create gets 201 and the delete gets 200 with that business in closedBusinessIds, the business is closed and her membership there is ended", async () => {
    const noa = await personWithNoUserRow();
    const businessId = randomUUID();

    const [created, deleted] = await inOrderAtPermissions([
      create(noa, businessId),
      removeByFunction(noa),
    ]);

    expect(created?.status, await created?.clone().text()).toBe(201);
    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    const answer = (await (deleted as Response).json()) as { closedBusinessIds: string[] };
    expect(answer.closedBusinessIds).toEqual([businessId]);
    const [business] = await db.admin`
      select deleted_at is not null as closed from identity.businesses where id = ${businessId}`;
    expect(business?.closed).toBe(true);
    const memberships = await membershipsOf(noa.userId, businessId);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.ended).toBe(true);
    await expectErased(noa);
  });

  it("Given Noa creates her first business and deletes her account at the same time, when the delete comes first, then the delete gets 200 with no closed business and the create gets 409 phone_not_verified, and no business or membership is made", async () => {
    const noa = await personWithNoUserRow();
    const businessId = randomUUID();

    const [deleted, created] = await inOrderAtLoginRow(noa, [
      removeByFunction(noa),
      create(noa, businessId),
    ]);

    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    expect(await deleted?.json()).toMatchObject({ closedBusinessIds: [] });
    expect(created?.status, await created?.clone().text()).toBe(409);
    expect(await codeOf(created as Response)).toBe("phone_not_verified");
    expect(await db.admin`select id from identity.businesses where id = ${businessId}`).toEqual([]);
    expect(await membershipsOf(noa.userId, businessId)).toEqual([]);
    await expectErased(noa);
  });

  it("Given Noa taps Delete my account twice at the same time, when both run, then both get 200 with the same deletedAt", async () => {
    const noa = await personWithNoUserRow();

    const [first, second] = await inOrderAtLoginRow(noa, [
      removeByFunction(noa),
      removeByFunction(noa),
    ]);

    expect(first?.status, await first?.clone().text()).toBe(200);
    expect(second?.status, await second?.clone().text()).toBe(200);
    const { deletedAt } = (await (first as Response).json()) as { deletedAt: string };
    expect(await second?.json()).toEqual({ deletedAt, closedBusinessIds: [] });
    await expectErased(noa);
  });

  it("Given Noa opens an invite to Bright Home while her account delete is still running, when both finish, then the join gets 404 invite_not_found, the delete gets 200, and she has no membership there", async () => {
    const shop = await brightHome();
    const noa = await personWithNoUserRow();
    const token = await inviteOf(shop, noa);
    let deleting: Promise<Response> | undefined;
    let joined: Response | undefined;

    // The join finds no user row, so it answers while the gate still holds the delete.
    await db.admin.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await tx`select 1 from auth.users where id = ${noa.userId} for no key update`;
      deleting = Promise.resolve(removeByFunction(noa)());
      await untilWaiting(db.admin, me?.pid as number, 1);
      joined = await join(noa, token)();
    });
    const deleted = await deleting;

    expect(deleted?.status, await deleted?.clone().text()).toBe(200);
    expect(joined?.status, await joined?.clone().text()).toBe(404);
    expect(await codeOf(joined as Response)).toBe("invite_not_found");
    expect(await membershipsOf(noa.userId, shop.businessId)).toEqual([]);
  });
});

describe("No change otherwise", () => {
  it("Given no delete runs, when a person joins by invite or creates a business, then the existing B38, B130 and B26 tests still pass (same answers)", async () => {
    const shop = await brightHome();
    const dani = await person();
    const token = await inviteOf(shop, dani);
    const avi = await person();

    const joined = await join(dani, token)();
    const created = await create(avi, randomUUID())();

    expect(joined.status, await joined.clone().text()).toBe(200);
    expect(created.status, await created.clone().text()).toBe(201);
    expect(await membershipsOf(dani.userId, shop.businessId)).toEqual([
      { active: true, ended: false },
    ]);
  });
});

describe("Permissions", () => {
  it.each([
    ["anon", "identity.join_invite"],
    ["authenticated", "identity.join_invite"],
    ["service_role", "identity.join_invite"],
    ["anon", "identity.create_business"],
    ["authenticated", "identity.create_business"],
    ["service_role", "identity.create_business"],
  ])(
    "Given anon, authenticated or service_role, when they run identity.join_invite or identity.create_business, then they are refused (only jovi_api runs them): %s runs %s",
    async (role, fn) => {
      const call =
        fn === "identity.join_invite"
          ? "select identity.join_invite('\\x00'::bytea)"
          : `select identity.create_business('${randomUUID()}'::uuid, 'X', 'America/Chicago', 50::smallint)`;

      const run = db.admin.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`);
        await tx.unsafe(call);
      });

      await expect(run).rejects.toMatchObject({ code: "42501" });
    },
  );

  it("Given Dani deletes her account while Mike joins Bright Home, when both finish, then Mike's join and membership are unchanged (the lock is only on Dani's own user row)", async () => {
    const shop = await brightHome();
    const dani = await person();
    const mike = await person();
    const mikeToken = await inviteOf(shop, mike);
    const deleteDani = await remove(dani);

    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held: (pid: number) => void = () => undefined;
    const isHeld = new Promise<number>((resolve) => {
      held = resolve;
    });
    const holder = db.admin.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await tx`select 1 from identity.users where id = ${dani.userId} for update`;
      held(me?.pid as number);
      await gate;
    });
    const holderPid = await isHeld;
    const deleting = deleteDani();
    let mikeJoined: Response;
    try {
      await untilWaiting(db.admin, holderPid, 1);
      // Mike's join never waits on Dani's row: it finishes while the gate still holds it.
      mikeJoined = await join(mike, mikeToken)();
    } finally {
      release();
      await holder;
    }
    const deleted = await deleting;

    expect(mikeJoined.status, await mikeJoined.clone().text()).toBe(200);
    expect(deleted.status, await deleted.clone().text()).toBe(200);
    expect(await membershipsOf(mike.userId, shop.businessId)).toEqual([
      { active: true, ended: false },
    ]);
  });
});

/** Joins Dani to the shop as a tech; her bearer then holds the membership. */
async function techOf(shop: Shop, who: Person): Promise<Person> {
  const joined = await join(who, await inviteOf(shop, who))();
  expect(joined.status, await joined.clone().text()).toBe(200);
  return { ...who, bearer: (await db.tokenFor(who.userId)).bearer };
}

/** A job of the tech, written straight in its state. */
async function jobOf(shop: Shop, tech: Person, status: "arrived" | "done") {
  const customerId = randomUUID();
  const jobId = randomUUID();
  await db.admin`
    insert into customers.customers (id, business_id, phone, name)
    values (${customerId}, ${shop.businessId}, ${nextPhone()}, 'Carla')`;
  await db.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, status, tech_id, address,
                           urgent, accepted_at, closed_at, closed_by, created_by)
    select ${jobId}, ${shop.businessId}, ${customerId}, t.id, ${status}, ${tech.userId},
           '1 Main St, Austin', false, now(),
           case when ${status} = 'done' then now() end,
           case when ${status} = 'done' then ${shop.owner.userId}::uuid end, ${shop.owner.userId}
      from jobs.job_types t where t.business_id = ${shop.businessId} limit 1`;
  return jobId;
}

/** The shop owes the tech $85 from one done job. */
async function owe85(shop: Shop, tech: Person) {
  const jobId = await jobOf(shop, tech, "done");
  await db.admin`
    insert into ledger.entries (business_id, tech_id, job_id, kind, cents, created_by)
    values (${shop.businessId}, ${tech.userId}, ${jobId}, 'job', 8500, ${shop.owner.userId})`;
}

/** The person's user, login, memberships and code rows, as saved. */
async function saved(who: Person) {
  const [row] = await db.admin`
    select (select to_jsonb(u) from identity.users u where u.id = ${who.userId}) as person,
           (select to_jsonb(l) from identity.user_logins l where l.user_id = ${who.userId}) as login,
           (select jsonb_agg(to_jsonb(m) order by m.id) from identity.memberships m
             where m.user_id = ${who.userId}) as memberships,
           (select jsonb_agg(to_jsonb(c) order by c.created_at) from identity.email_codes c
             where c.user_id = ${who.userId}) as codes,
           (select count(*)::int from audit.log a where a.actor_user_id = ${who.userId}) as audit`;
  return row;
}

const codeRowsOf = (who: Person) =>
  db.admin`select wrong_tries, used_at from identity.email_codes where user_id = ${who.userId}`;

const isDeleted = async (who: Person) => {
  const [row] = await db.admin`
    select deleted_at is not null as deleted from identity.users where id = ${who.userId}`;
  return row?.deleted as boolean;
};

describe("The emailed code on saved rows", () => {
  it("Given Dani asked for a code, when the database is read, then the row has purpose account_delete, her user id and only HMACs of the address, IP and code", async () => {
    const dani = await person();

    const code = await codeFor(dani);

    const rows = await db.admin`select * from identity.email_codes`;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      purpose: "account_delete",
      user_id: dani.userId,
      address_hmac: hmac("email", dani.email),
      ip_hmac: hmac("ip", IP),
      code_hmac: hmac("code", code),
    });
    const values = Object.values(rows[0] ?? {}).map(String);
    expect(values.filter((value) => [dani.email, IP, code].includes(value))).toEqual([]);
  });

  it("Given Dani got a code, when she deletes her account with it, then she gets 200 with deletedAt, her account is deleted and her code rows are gone", async () => {
    const dani = await person();
    const code = await codeFor(dani);

    const response = await removeWith(dani, code)();

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({
      deletedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      closedBusinessIds: [],
    });
    await expectErased(dani);
    expect(await codeRowsOf(dani)).toEqual([]);
  });

  it("Given Dani got a code, when she deletes her account with a wrong one, then she gets 422 code_invalid, one wrong try is saved and her account stays", async () => {
    const dani = await person();
    const code = await codeFor(dani);

    const response = await removeWith(dani, notThe(code))();

    expect(response.status, await response.clone().text()).toBe(422);
    expect(await codeOf(response)).toBe("code_invalid");
    expect(await codeRowsOf(dani)).toEqual([{ wrong_tries: 1, used_at: null }]);
    expect(await isDeleted(dani)).toBe(false);
  });

  it("Given Dani is owed $85 and has the right code, when she deletes her account, then she gets 409 open_balance, nothing changes and the same code still works after the balance is settled", async () => {
    const shop = await brightHome();
    const dani = await techOf(shop, await person());
    await owe85(shop, dani);
    const code = await codeFor(dani);
    const before = await saved(dani);

    const refused = await removeWith(dani, code)();
    const after = await saved(dani);
    const settled = await post(
      shop.owner.app,
      shop.owner.bearer,
      "/v1/settlements",
      { businessId: shop.businessId, techId: dani.userId },
      { "idempotency-key": randomUUID() },
    );
    const done = await removeWith(dani, code)();

    expect(refused.status, await refused.clone().text()).toBe(409);
    expect(await codeOf(refused)).toBe("open_balance");
    expect(after).toEqual(before);
    expect(settled.status, await settled.clone().text()).toBe(201);
    expect(done.status, await done.clone().text()).toBe(200);
    await expectErased(dani);
  });

  it("Given Dani has a job arrived and the right code, when she deletes her account, then she gets 409 started_job and the code is not spent", async () => {
    const shop = await brightHome();
    const dani = await techOf(shop, await person());
    await jobOf(shop, dani, "arrived");
    const code = await codeFor(dani);

    const response = await removeWith(dani, code)();

    expect(response.status, await response.clone().text()).toBe(409);
    expect(await codeOf(response)).toBe("started_job");
    expect(await codeRowsOf(dani)).toEqual([{ wrong_tries: 0, used_at: null }]);
    expect(await isDeleted(dani)).toBe(false);
  });

  it("Given Dani deleted her account and her token is still valid, when she sends the same delete again, then she gets 200 with the same deletedAt and no closed businesses", async () => {
    const shop = await brightHome();
    // The shop's sole owner: the first answer names a closed business, the repeat must not.
    const deleteOwner = await remove(shop.owner);

    const first = await deleteOwner();
    const again = await deleteOwner();

    expect(first.status, await first.clone().text()).toBe(200);
    expect(again.status, await again.clone().text()).toBe(200);
    const answer = (await first.json()) as { deletedAt: string; closedBusinessIds: string[] };
    expect(answer.closedBusinessIds).toEqual([shop.businessId]);
    expect(await again.json()).toEqual({ deletedAt: answer.deletedAt, closedBusinessIds: [] });
  });

  it("Given Dani sends the same right code twice at once, when both finish, then both get 200 with the same deletedAt and one account.delete audit row per business", async () => {
    const shops = [await brightHome(), await brightHome()];
    let dani = await person();
    for (const shop of shops) dani = await techOf(shop, dani);
    const deleteDani = await remove(dani);

    const [first, second] = await inOrderAtRow(
      db.admin,
      (tx) => tx`select 1 from identity.email_codes where user_id = ${dani.userId} for update`,
      [deleteDani, deleteDani],
    );

    expect(first?.status, await first?.clone().text()).toBe(200);
    expect(second?.status, await second?.clone().text()).toBe(200);
    expect(await second?.json()).toEqual(await first?.json());
    const audit = await db.admin`
      select business_id, count(*)::int as n from audit.log
       where actor_user_id = ${dani.userId} and action = 'account.delete'
       group by business_id order by business_id`;
    expect(audit).toEqual(
      shops
        .map((shop) => shop.businessId)
        .sort()
        .map((business_id) => ({ business_id, n: 1 })),
    );
  });

  it("Given the delete fails halfway, when the database is read, then the account and the code are both as before", async () => {
    const dani = await person();
    const deleteDani = await remove(dani);
    const before = await saved(dani);
    // The list of deleted accounts is the delete's last write: everything before it must roll back.
    await db.admin.unsafe(`
      create function public.b391_fail() returns trigger language plpgsql as
        $$ begin raise exception 'b391 halfway'; end $$;
      create trigger b391_fail before insert on identity.deleted_accounts
        for each row execute function public.b391_fail();`);

    let response: Response;
    try {
      response = await deleteDani();
    } finally {
      await db.admin.unsafe("drop function public.b391_fail() cascade");
    }

    expect(response.status).toBe(500);
    expect(await saved(dani)).toEqual(before);
    expect(await codeRowsOf(dani)).toEqual([{ wrong_tries: 0, used_at: null }]);
  });

  it("Given Dani has a live password reset code and a live account deletion code, when each is used for the other, then both are refused as code_invalid, her account stays and her password is not changed", async () => {
    const dani = await person();
    const asked = await post(dani.app, dani.bearer, "/auth/password-resets", { name: dani.email });
    expect(asked.status, await asked.clone().text()).toBe(202);
    const resetCode = dani.sent.at(-1)?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code sent";
    // The reset is older, as in real use. The resend wait is per purpose (B411).
    await db.admin`
      update identity.email_codes set created_at = created_at - interval '1 minute'`;
    const deleteCode = await codeFor(dani);

    const deleted = await removeWith(dani, resetCode)();
    const reset = await post(dani.app, dani.bearer, "/auth/password-resets/confirm", {
      name: dani.email,
      code: deleteCode,
      password: "red-truck-locks-77",
    });

    for (const refused of [deleted, reset]) {
      expect(refused.status, await refused.clone().text()).toBe(422);
      expect(await codeOf(refused)).toBe("code_invalid");
    }
    expect(await isDeleted(dani)).toBe(false);
    const [login] = await db.admin`
      select password_hash from identity.user_logins where user_id = ${dani.userId}`;
    expect(login?.password_hash).toBeNull();
    // The delete code was live all along: only its purpose refused the reset.
    expect((await removeWith(dani, deleteCode)()).status).toBe(200);
  });

  it("Given Mike got an account deletion code, when Dani deletes her account with it, then she gets 422 code_invalid, both accounts stay and Mike's code still works for him", async () => {
    const mike = await person();
    const dani = await person();
    const code = await codeFor(mike);

    const response = await removeWith(dani, code)();

    expect(response.status, await response.clone().text()).toBe(422);
    expect(await codeOf(response)).toBe("code_invalid");
    expect([await isDeleted(dani), await isDeleted(mike)]).toEqual([false, false]);
    expect(await codeRowsOf(mike)).toEqual([{ wrong_tries: 0, used_at: null }]);
    expect((await removeWith(mike, code)()).status).toBe(200);
  });

  it("Given Avi is the sole owner of Bright Home, when he deletes his account with a wrong code, then Bright Home stays open", async () => {
    const shop = await brightHome();
    const code = await codeFor(shop.owner);

    const response = await removeWith(shop.owner, notThe(code))();

    expect(response.status, await response.clone().text()).toBe(422);
    const [business] = await db.admin`
      select deleted_at is null as open from identity.businesses where id = ${shop.businessId}`;
    expect(business?.open).toBe(true);
    expect(await isDeleted(shop.owner)).toBe(false);
  });
});

/** Code rows to the person's address, 10 minutes apart and the newest 10 minutes old. */
async function seedCodes(who: Person, purpose: "password_reset" | "account_delete", rows: number) {
  for (let i = 1; i <= rows; i++) {
    await db.admin`
      insert into identity.email_codes
        (purpose, address_hmac, ip_hmac, code_hmac, created_at, expires_at, user_id)
      values (${purpose}, ${hmac("email", who.email)}, ${hmac("ip", `10.4.11.${i}`)},
              ${hmac("code", "123456")}, now() - make_interval(mins => ${i * 10}),
              now() - make_interval(mins => ${i * 10 - 10}),
              ${purpose === "account_delete" ? who.userId : null})`;
  }
}

const askDeleteCode = (who: Person) => post(who.app, who.bearer, "/v1/me/delete/codes");

describe("Code limits per purpose", () => {
  it("Given 5 password reset rows for an address in the real database, when the next account deletion code and the next reset are asked, then the first gets 202 and the second 429", async () => {
    const dani = await person();
    await seedCodes(dani, "password_reset", 5);

    const deleteCode = await askDeleteCode(dani);
    const reset = await post(dani.app, dani.bearer, "/auth/password-resets", { name: dani.email });

    expect(deleteCode.status, await deleteCode.clone().text()).toBe(202);
    expect(reset.status, await reset.clone().text()).toBe(429);
    expect(await codeOf(reset)).toBe("rate_limited");
    expect(dani.sent.map((m) => m.to)).toEqual([dani.email]);
  });

  it("Given 4 account deletion codes for Dani's address in the last hour, when two more are asked at once, then only one passes", async () => {
    const dani = await person();
    await seedCodes(dani, "account_delete", 4);

    // Both calls wait at the email send lock, so they surely overlap.
    const answers = await inOrderAtRow(
      db.admin,
      (tx) => tx`select pg_advisory_xact_lock(hashtextextended('identity.email_codes', 0))`,
      [() => askDeleteCode(dani), () => askDeleteCode(dani)],
    );

    expect(answers.map((r) => r.status).sort()).toEqual([202, 429]);
    const refused = answers.find((r) => r.status === 429);
    expect(refused && (await codeOf(refused))).toBe("rate_limited");
    expect(dani.sent).toHaveLength(1);
    expect(await codeRowsOf(dani)).toHaveLength(5);
  });
});
