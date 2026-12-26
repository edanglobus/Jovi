// B652: the list, edit and remove of outside techs through the real routes on a real Postgres.
// Rules that need no route are in supabase/tests/outside_techs.sql.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b652.md
import { randomUUID } from "node:crypto";
import type {
  ApiError,
  JobClose,
  JobDetail,
  JobPercentPreview,
  OutsideTech,
  PermissionKey,
  SettleUpsPage,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../../../../platform/db";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;
interface Person {
  userId: string;
  phone: string;
  bearer: string;
  app: App;
}

const call = (who: Person, method: string, path: string, body?: unknown) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(method === "POST" ? { "idempotency-key": randomUUID() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}
/** The status and the error's code, like "409 has_open_job"; only the status when it worked. */
async function codeOf(pending: Response | Promise<Response>) {
  const response = await pending;
  if (response.ok) return `${response.status}`;
  return `${response.status} ${((await response.json()) as ApiError).error.code}`;
}

async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, bearer, app: db.app({ db: pool }) };
}
const freshToken = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

/** An owner with a business. */
async function shop() {
  const founder = await person();
  const businessId = randomUUID();
  const body = {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  };
  await ok(call(founder, "POST", "/v1/businesses", body), 201);
  return { businessId, owner: await freshToken(founder) };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A tech who joined by invite. */
async function techOf({ businessId, owner }: Shop) {
  const joiner = await person();
  const invite = { businessId, phone: joiner.phone, name: "Ann" };
  const { token } = await ok<{ token: string }>(call(owner, "POST", "/v1/invites", invite), 201);
  await ok(call(joiner, "POST", "/v1/invites/join", { token }));
  return freshToken(joiner);
}

/** Takes rights from the owner's role. Without a new token: the old one still holds them. */
const takeRights = ({ businessId }: Shop, ...keys: PermissionKey[]) => db.admin`
  update identity.role_permissions set deleted_at = now()
   where business_id = ${businessId} and permission_key = any (${keys})
     and role_id in (select id from identity.roles where business_id = ${businessId} and key = 'owner')`;

/** An outside tech, saved with the door B653 will call. */
async function saveTech(
  { businessId }: Shop,
  name: string,
  { phone = nextPhone(), percent = null as number | null } = {},
) {
  const [row] = await db.admin<{ tech_id: string }[]>`
    select identity.outside_tech_to_send(
      ${businessId}, null, ${name}, ${phone}, ${percent}::smallint) ->> 'tech_id' as tech_id`;
  return { techId: row?.tech_id as string, phone };
}

type TakenStatus = "accepted" | "on_the_way" | "arrived";
/** A job in the hands of an outside tech, written straight: their accept comes with B654. */
async function heldJob(s: Shop, techId: string, status: TakenStatus = "accepted") {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const body = {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Grace Kim",
    address: "7 Cedar Ct, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  };
  await ok(call(s.owner, "POST", "/v1/jobs", body), 201);
  await db.admin`
    update jobs.jobs set status = 'accepted', tech_id = ${techId}, accepted_at = now()
     where id = ${jobId}`;
  const steps = { accepted: [], on_the_way: ["on_the_way"], arrived: ["on_the_way", "arrived"] };
  for (const step of steps[status]) {
    await db.admin`update jobs.jobs set status = ${step} where id = ${jobId}`;
  }
  return jobId;
}

/** The owner closes it. card: the business holds the money and owes the tech. cash: the other way. */
async function closeJob(s: Shop, jobId: string, paymentMethod: "card" | "cash" = "card") {
  const { businessId, owner } = s;
  const body = { businessId, result: "done", amountCents: 20_000, parts: [], paymentMethod };
  const { close } = await ok<{ close: JobClose }>(
    call(owner, "POST", `/v1/jobs/${jobId}/close`, body),
  );
  return close.money;
}
const settle = (s: Shop, techId: string) =>
  ok(call(s.owner, "POST", "/v1/settlements", { businessId: s.businessId, techId }), 201);

const listResponse = (who: Person, businessId: string, query = "") =>
  call(who, "GET", `/v1/outside-techs?businessId=${businessId}${query}`);
const list = (s: Shop, query = "") =>
  ok<{ items: OutsideTech[]; nextCursor: string | null }>(
    listResponse(s.owner, s.businessId, query),
  );
const edit = (who: Person, businessId: string, techId: string, fields: object) =>
  call(who, "PATCH", `/v1/outside-techs/${techId}`, { businessId, ...fields });
const remove = (who: Person, businessId: string, techId: string) =>
  call(who, "DELETE", `/v1/outside-techs/${techId}?businessId=${businessId}`);
const all = async (s: Shop) => (await list(s)).items;

const jobOf = async (s: Shop, jobId: string) =>
  (
    await ok<{ job: JobDetail }>(
      call(s.owner, "GET", `/v1/jobs/${jobId}?businessId=${s.businessId}`),
    )
  ).job;
const auditRows = async (s: Shop) => {
  const [row] = await db.admin`
    select count(*)::int as rows from audit.log where business_id = ${s.businessId}`;
  return row?.rows as number;
};

describe("the list of outside techs", () => {
  it("Given saved outside techs, when the list is read, then each has name, phone, last share, jobs count and asked to join, newest first, in pages", async () => {
    const s = await shop();
    // Newest first goes by the time in the id, in ms: each is saved in a later one.
    const nextMs = () => db.admin`select pg_sleep(0.002)`;
    const zoe = await saveTech(s, "Zoe Lane", { percent: 45 });
    await nextMs();
    const marco = await saveTech(s, "Marco Diaz");
    await nextMs();
    const ida = await saveTech(s, "Ida Holt", { percent: 0 });
    await closeJob(s, await heldJob(s, zoe.techId));
    await heldJob(s, zoe.techId);
    await db.admin`
      update identity.outside_techs set asked_to_join_at = '2026-12-24T10:00:00Z'
       where user_id = ${marco.techId}`;

    const first = await list(s, "&limit=2");
    const second = await list(s, `&limit=2&cursor=${first.nextCursor}`);

    expect(first.items).toEqual([
      { ...ida, name: "Ida Holt", techPercent: 0, jobs: 0, askedToJoinAt: null },
      {
        ...marco,
        name: "Marco Diaz",
        techPercent: null,
        jobs: 0,
        askedToJoinAt: "2026-12-24T10:00:00.000Z",
      },
    ]);
    expect(second).toEqual({
      items: [{ ...zoe, name: "Zoe Lane", techPercent: 45, jobs: 2, askedToJoinAt: null }],
      nextCursor: null,
    });
    // The cursor is in the url, so in request logs: an id, no name or phone.
    const cursor = Buffer.from(first.nextCursor ?? "", "base64url").toString();
    expect(cursor).toContain(marco.techId);
    expect(cursor).not.toMatch(/Marco|\+1512/);
  });

  it("Given a member, a removed outside tech and one of another business, when the list is read, then none of them is in it", async () => {
    const s = await shop();
    const other = await shop();
    const ann = await techOf(s);
    const gone = await saveTech(s, "Gone Guy");
    const stays = await saveTech(s, "Otis Reed");
    const theirs = await saveTech(other, "Bea Moss");
    await remove(s.owner, s.businessId, gone.techId);

    const ids = (await all(s)).map((tech) => tech.techId);

    expect(ids).toEqual([stays.techId]);
    expect(ids).not.toContain(ann.userId);
    expect((await all(other)).map((tech) => tech.techId)).toEqual([theirs.techId]);
  });
});

describe("editing an outside tech", () => {
  it("Given a name, phone or share, when it is edited, then only the fields sent change, and jobs they have keep their own percent", async () => {
    const s = await shop();
    const { techId, phone } = await saveTech(s, "Otis", { percent: 45 });
    const done = await heldJob(s, techId);
    await closeJob(s, done);
    const open = await heldJob(s, techId);
    await ok(
      call(s.owner, "PUT", `/v1/jobs/${open}/percent`, {
        businessId: s.businessId,
        jobPercent: 30,
      }),
    );
    const saved = { techId, name: "Otis", phone, techPercent: 45, jobs: 2, askedToJoinAt: null };
    const send = async (fields: object) =>
      (await ok<{ outsideTech: OutsideTech }>(edit(s.owner, s.businessId, techId, fields)))
        .outsideTech;

    const named = await send({ name: " Otis Reed " });
    const moved = await send({ phone: "(512) 558-9001" });
    const shared = await send({ techPercent: 60 });

    expect(named).toEqual({ ...saved, name: "Otis Reed" });
    expect(moved).toEqual({ ...named, phone: "+15125589001" });
    expect(shared).toEqual({ ...moved, techPercent: 60 });
    expect(await all(s)).toEqual([shared]);
    const [closed] = await db.admin`select tech_percent from jobs.jobs where id = ${done}`;
    const { preview } = await ok<{ preview: JobPercentPreview }>(
      call(s.owner, "GET", `/v1/jobs/${open}/percent-preview?businessId=${s.businessId}`),
    );
    expect(closed).toEqual({ tech_percent: 45 });
    expect(preview).toMatchObject({ jobPercent: 30, percent: 30, techName: "Otis Reed" });
    expect((await closeJob(s, open))?.techPercent).toBe(30);
  });

  it("Given the phone of an active member, when it is typed in an edit, then 409 `already_member` and nothing is saved", async () => {
    const s = await shop();
    const ann = await techOf(s);
    const otis = await saveTech(s, "Otis", { percent: 45 });
    const before = await all(s);

    const answers = [
      await codeOf(
        edit(s.owner, s.businessId, otis.techId, {
          name: "Ann",
          phone: ann.phone,
          techPercent: 10,
        }),
      ),
      await codeOf(edit(s.owner, s.businessId, otis.techId, { phone: s.owner.phone })),
    ];

    expect(answers).toEqual(["409 already_member", "409 already_member"]);
    expect(await all(s)).toEqual(before);
  });

  it("Given the phone of another outside tech of the business, when it is typed in an edit, then 409 `outside_tech_phone_taken` and nothing is saved", async () => {
    const s = await shop();
    const otis = await saveTech(s, "Otis");
    const nell = await saveTech(s, "Nell");
    const before = await all(s);

    const taken = await codeOf(
      edit(s.owner, s.businessId, otis.techId, { name: "Nell", phone: nell.phone }),
    );
    const after = await all(s);
    // Their own phone again is no one else's.
    const same = await codeOf(edit(s.owner, s.businessId, otis.techId, { phone: otis.phone }));

    expect(taken).toBe("409 outside_tech_phone_taken");
    expect(after).toEqual(before);
    expect(same).toBe("200");
  });
});

describe("removing an outside tech", () => {
  it.each(["accepted", "on_the_way", "arrived"] as const)(
    "Given a job that is %s, when the person is removed, then 409 `has_open_job` and nothing changes",
    async (status) => {
      const s = await shop();
      const { techId } = await saveTech(s, "Otis");
      // Money open too: the job is said first.
      await closeJob(s, await heldJob(s, techId));
      const jobId = await heldJob(s, techId, status);
      const before = [await all(s), await auditRows(s)];

      const answer = await codeOf(remove(s.owner, s.businessId, techId));

      expect(answer).toBe("409 has_open_job");
      expect([await all(s), await auditRows(s)]).toEqual(before);
      expect(await jobOf(s, jobId)).toMatchObject({ status, techId, techName: "Otis" });
    },
  );

  it.each([
    ["the business owes them", "card"],
    ["they owe the business", "cash"],
  ] as const)(
    "Given a balance that is not zero (%s), when the person is removed, then 409 `open_balance` and nothing changes",
    async (_case, paymentMethod) => {
      const s = await shop();
      const { techId } = await saveTech(s, "Otis");
      await closeJob(s, await heldJob(s, techId), paymentMethod);
      const before = [await all(s), await auditRows(s)];

      const answer = await codeOf(remove(s.owner, s.businessId, techId));

      expect(answer).toBe("409 open_balance");
      expect([await all(s), await auditRows(s)]).toEqual(before);
    },
  );

  it("Given no open job and a zero balance, when the person is removed, then 204, name and phone are gone, and their jobs, ledger lines and settle-ups stay with no name", async () => {
    const s = await shop();
    const { techId } = await saveTech(s, "Otis", { percent: 45 });
    const jobId = await heldJob(s, techId);
    await closeJob(s, jobId);
    await settle(s, techId);
    const read = async () => {
      const of = `businessId=${s.businessId}&techId=${techId}`;
      // No route lists a line once it is settled.
      const lines = await db.admin`
        select cents::int from ledger.entries where tech_id = ${techId} order by id`;
      const settled = await ok<SettleUpsPage>(call(s.owner, "GET", `/v1/settle-ups?${of}`));
      const { techId: holder, techName, status } = await jobOf(s, jobId);
      return {
        job: { holder, status },
        lines: lines.map((line) => line.cents),
        settled: settled.items.map((item) => item.amountCents),
        names: [techName, ...settled.items.map((item) => item.techName)],
      };
    };
    const before = await read();

    const answer = await remove(s.owner, s.businessId, techId);

    expect(answer.status, await answer.clone().text()).toBe(204);
    // 45% of $200.00.
    expect(before).toEqual({
      job: { holder: techId, status: "done" },
      lines: [9_000],
      settled: [9_000],
      names: ["Otis", "Otis"],
    });
    expect(await read()).toEqual({ ...before, names: [null, null] });
    expect(await all(s)).toEqual([]);
    const [row] = await db.admin`
      select o.name, o.phone, o.deleted_at is not null as removed, u.deleted_at is not null as gone
        from identity.outside_techs o join identity.users u on u.id = o.user_id
       where o.user_id = ${techId}`;
    expect(row).toEqual({ name: null, phone: null, removed: true, gone: true });
  });

  it("Given a removed person, when they are removed again, then 204 and nothing is written; when they are edited, then 404", async () => {
    const s = await shop();
    const { techId } = await saveTech(s, "Otis");
    const first = await codeOf(remove(s.owner, s.businessId, techId));
    const rows = await auditRows(s);

    const again = await codeOf(remove(s.owner, s.businessId, techId));
    const edited = await codeOf(edit(s.owner, s.businessId, techId, { name: "Otis" }));
    const unknown = await codeOf(remove(s.owner, s.businessId, randomUUID()));

    expect([first, again, edited, unknown]).toEqual([
      "204",
      "204",
      "404 not_found",
      "404 not_found",
    ]);
    expect(await auditRows(s)).toBe(rows);
  });
});

describe("who may use outside techs", () => {
  const DENIED = "403 permission_denied";
  /** The three routes for one caller, one after the other. */
  const three = async (who: Person, businessId: string, techId: string) => [
    await codeOf(listResponse(who, businessId)),
    await codeOf(edit(who, businessId, techId, { name: "Eve" })),
    await codeOf(remove(who, businessId, techId)),
  ];

  it("Given a tech, when they call any of the three routes, then 403", async () => {
    const s = await shop();
    const { techId } = await saveTech(s, "Otis");
    const before = await all(s);

    const answers = await three(await techOf(s), s.businessId, techId);

    expect(answers).toEqual([DENIED, DENIED, DENIED]);
    expect(await all(s)).toEqual(before);
  });

  it.each(["team.manage", "job.assign"] as const)(
    "Given an owner's role without `%s`, when the list is read, then 403",
    async (missing) => {
      const s = await shop();
      await saveTech(s, "Otis");
      const allowed = await codeOf(listResponse(s.owner, s.businessId));
      await takeRights(s, missing);

      const answer = await codeOf(listResponse(await freshToken(s.owner), s.businessId));

      expect([allowed, answer]).toEqual(["200", DENIED]);
    },
  );

  it("Given `team.manage` without `team.erase`, when a person is removed, then 403", async () => {
    const s = await shop();
    const { techId } = await saveTech(s, "Otis");
    await takeRights(s, "team.erase");
    const manager = await freshToken(s.owner);

    const answer = await codeOf(remove(manager, s.businessId, techId));

    expect(answer).toBe(DENIED);
    expect((await all({ ...s, owner: manager })).map((tech) => tech.name)).toEqual(["Otis"]);
  });

  it("Given a right taken away after the token was made, when any of the three is called, then 403", async () => {
    const s = await shop();
    const { techId } = await saveTech(s, "Otis");
    const before = await codeOf(listResponse(s.owner, s.businessId));
    await takeRights(s, "job.assign");
    const list = await codeOf(listResponse(s.owner, s.businessId));
    await takeRights(s, "team.manage", "team.erase");

    const answers = await three(s.owner, s.businessId, techId);

    expect([before, list]).toEqual(["200", DENIED]);
    expect(answers).toEqual([DENIED, DENIED, DENIED]);
    const [row] = await db.admin`
      select name from identity.outside_techs where user_id = ${techId}`;
    expect(row).toEqual({ name: "Otis" });
  });

  it("Given an owner of business B, when they use an outside tech of business A, with either business id, then 404", async () => {
    const a = await shop();
    const b = await shop();
    const { techId } = await saveTech(a, "Otis");
    const before = await all(a);

    const withA = await three(b.owner, a.businessId, techId);
    const withB = (await three(b.owner, b.businessId, techId)).slice(1);

    expect(withA).toEqual(["404 not_found", "404 not_found", "404 not_found"]);
    expect(withB).toEqual(["404 not_found", "404 not_found"]);
    expect(await all(b)).toEqual([]);
    expect(await all(a)).toEqual(before);
  });

  it("Given two businesses with the same phone saved, when either reads its list or edits, then nothing tells about the other", async () => {
    const [a, b] = [await shop(), await shop()];
    const phone = nextPhone();
    const inA = await saveTech(a, "Otis Reed", { phone, percent: 45 });
    const inB = await saveTech(b, "Big O", { phone });
    const second = await saveTech(b, "Nell");
    const onlyInA = await saveTech(a, "Zoe");
    await heldJob(a, inA.techId);

    const lists = [await all(a), await all(b)];
    // One is saved in A, the other is A's owner's: in B both are free.
    const free = await codeOf(edit(b.owner, b.businessId, second.techId, { phone: onlyInA.phone }));
    const member = await codeOf(
      edit(b.owner, b.businessId, second.techId, { phone: a.owner.phone }),
    );

    expect(inA.techId).not.toBe(inB.techId);
    // By id, not by place: two saved in the same millisecond may come in either order.
    const found = (items: OutsideTech[] | undefined, techId: string) =>
      items?.find((tech) => tech.techId === techId);
    expect(lists.map((items) => items.length)).toEqual([2, 2]);
    expect(found(lists[0], inA.techId)).toMatchObject({
      techId: inA.techId,
      name: "Otis Reed",
      jobs: 1,
    });
    expect(found(lists[1], inB.techId)).toEqual({
      techId: inB.techId,
      name: "Big O",
      phone,
      techPercent: null,
      jobs: 0,
      askedToJoinAt: null,
    });
    expect([free, member]).toEqual(["200", "200"]);
    expect(await all(a)).toEqual(lists[0]);
  });

  it("Given an outside tech, when anything reads their permissions, then they have none and can't log in", async () => {
    const s = await shop();
    const { techId, phone } = await saveTech(s, "Otis");
    // Even a token made for them opens nothing.
    const { bearer, caller } = await db.tokenFor(techId);
    const otis: Person = { userId: techId, phone, bearer, app: db.app({ db: pool }) };

    const answers = await three(otis, s.businessId, techId);

    expect(caller.businesses).toEqual({});
    for (const answer of answers) expect(answer).toMatch(/^403 /);
    const [login] = await db.admin`
      select (select count(*)::int from auth.users where id = ${techId}) as logins,
             identity.user_id_by_phone(${phone}) as by_phone`;
    expect(login).toEqual({ logins: 0, by_phone: null });
  });
});
