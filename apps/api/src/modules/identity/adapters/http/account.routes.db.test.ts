// Spec: agent-os/specs/2026-12-22-1600-delete-account-race (acceptance, all lines) and
// 2026-12-22-1801-first-business-lock (B363, the describe on a person with no user row).
// Races run on two connections in forced order: the gate holds the row the first call runs into
// (the person's identity.users row; auth.users or identity.permissions when there is none yet).
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512557${String(3560 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (app: App, bearer: string, path: string, body?: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

interface Person {
  userId: string;
  phone: string;
  bearer: string;
  /** Own pool, so the person's calls never queue behind another's connection. */
  app: App;
}

/** An account with no business. */
async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** A login with a verified phone and no `identity.users` row yet (B363). */
async function personWithNoUserRow(): Promise<Person> {
  const phone = nextPhone();
  const userId = randomUUID();
  await db.admin`
    insert into auth.users (id, phone, phone_confirmed_at)
    values (${userId}, ${phone.replace("+", "")}, now())`;
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, bearer, app: db.app({ db: db.openDb(2) }) };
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

const remove = (who: Person) => () => post(who.app, who.bearer, "/v1/me/delete");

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

    const [deleted, joined] = await inOrderAtUserRow(db.admin, dani.userId, [
      remove(dani),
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

    const [joined, deleted] = await inOrderAtUserRow(db.admin, dani.userId, [
      join(dani, token),
      remove(dani),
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
      const calls = deleteFirst
        ? [remove(dani), join(dani, token)]
        : [join(dani, token), remove(dani)];

      const answers = await inOrderAtUserRow(db.admin, dani.userId, calls);

      await expectNoCrash(answers);
    },
  );
});

describe("Create a business and delete at the same time", () => {
  it("Given Avi deletes his account and creates a business at the same time, when the delete gets his user row first, then the create gets 409 phone_not_verified and no business or membership is made", async () => {
    const avi = await person();
    const businessId = randomUUID();

    const [deleted, created] = await inOrderAtUserRow(db.admin, avi.userId, [
      remove(avi),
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

    const [created, deleted] = await inOrderAtUserRow(db.admin, avi.userId, [
      create(avi, businessId),
      remove(avi),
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

    const [created, deleted] = await inOrderAtPermissions([create(noa, businessId), remove(noa)]);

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

    const [deleted, created] = await inOrderAtLoginRow(noa, [remove(noa), create(noa, businessId)]);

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

    const [first, second] = await inOrderAtLoginRow(noa, [remove(noa), remove(noa)]);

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
      deleting = Promise.resolve(remove(noa)());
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
    const deleting = remove(dani)();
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
