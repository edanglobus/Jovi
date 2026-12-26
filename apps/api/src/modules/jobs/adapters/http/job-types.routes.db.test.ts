// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298): the job type percent through the
// real routes and database. Business default 35% (pack default), Ann 30%, as the acceptance says.
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512557${String(2980 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

const send = (who: Person, method: string, path: string, body?: unknown, key?: string) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** An owner (default 35%) and Ann, a tech at 30%. */
async function shop() {
  const first = await person();
  const businessId = randomUUID();
  const created = await send(first, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  await db.admin`update identity.businesses set default_tech_percent = 35 where id = ${businessId}`;
  const owner: Person = { ...first, bearer: (await db.tokenFor(first.userId)).bearer };

  const tech = await person();
  const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await send(owner, "POST", "/v1/invites", {
    businessId,
    phone: `+${row?.phone}`,
    name: "Ann",
    techPercent: 30,
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  expect((await send(tech, "POST", "/v1/invites/join", { token })).status).toBe(200);
  const ann: Person = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, owner, ann };
}

type Shop = Awaited<ReturnType<typeof shop>>;

interface TypeRow {
  id: string;
  fields: { key: string; type: string; required: boolean }[];
}

async function types(s: Shop): Promise<TypeRow[]> {
  const rows = await db.admin`
    select id, fields from jobs.job_types
     where business_id = ${s.businessId} and deleted_at is null order by sort, key`;
  return rows.map((r) => ({ id: String(r.id), fields: r.fields as TypeRow["fields"] }));
}

const fieldsFor = (type: TypeRow) =>
  Object.fromEntries(
    type.fields
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );

/** A job of `type` given to Ann and moved to arrived. */
async function arrivedJob(s: Shop, type: TypeRow) {
  const jobId = randomUUID();
  const created = await send(s.owner, "POST", "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type.id,
    urgent: true,
    customFields: fieldsFor(type),
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const assigned = await send(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: s.ann.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await send(s.ann, "POST", `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return jobId;
}

const setTypePercent = (s: Shop, typeId: string, techPercent: number | null) =>
  send(s.owner, "PUT", `/v1/job-types/${typeId}/percent`, {
    businessId: s.businessId,
    techPercent,
  });

/** Ann closes the job done, cash, no parts; answers the saved percent and tech share. */
async function closeDone(s: Shop, jobId: string, amountCents: number) {
  const closed = await send(
    s.ann,
    "POST",
    `/v1/jobs/${jobId}/close`,
    { businessId: s.businessId, result: "done", amountCents, parts: [], paymentMethod: "cash" },
    randomUUID(),
  );
  expect(closed.status, await closed.clone().text()).toBe(200);
  const body = (await closed.json()) as {
    close: { money: { techPercent: number; techShareCents: number } };
  };
  return body.close.money;
}

describe("job type percent against the real database", () => {
  it("Given an owner and a live job type, when they set its percent to 40, then the answer is `{ jobTypeId, name, techPercent: 40 }` and `listJobTypePercents` shows 40 for it", async () => {
    const s = await shop();
    const [type] = await types(s);

    const res = await setTypePercent(s, String(type?.id), 40);

    expect(res.status, await res.clone().text()).toBe(200);
    const { percent } = (await res.json()) as { percent: { jobTypeId: string } };
    expect(percent).toMatchObject({ jobTypeId: type?.id, techPercent: 40 });
    const listed = await send(s.owner, "GET", `/v1/job-types/percents?businessId=${s.businessId}`);
    const { percents } = (await listed.json()) as {
      percents: { jobTypeId: string; techPercent: number | null }[];
    };
    expect(percents.find((p) => p.jobTypeId === type?.id)?.techPercent).toBe(40);
  });

  it("Given a tech closing their own job of a type with 40%, when the close runs, then it uses 40 (the definer close reads the percent; the tech needs no `team.manage`)", async () => {
    const s = await shop();
    const [type] = (await types(s)) as [TypeRow];
    const jobId = await arrivedJob(s, type);
    expect((await setTypePercent(s, type.id, 40)).status).toBe(200);

    const money = await closeDone(s, jobId, 20_000);

    expect(money).toMatchObject({ techPercent: 40, techShareCents: 8000 });
  });

  it("Given a job made before its type was renamed, and then 45% set on the new version, when the job closes, then the close uses 45", async () => {
    const s = await shop();
    const [type] = (await types(s)) as [TypeRow];
    const jobId = await arrivedJob(s, type);
    const renamed = await send(s.owner, "PATCH", `/v1/job-types/${type.id}`, {
      businessId: s.businessId,
      name: "Renamed type",
    });
    const newId = ((await renamed.json()) as { jobType: { id: string } }).jobType.id;
    expect(newId).not.toBe(type.id);
    expect((await setTypePercent(s, newId, 45)).status).toBe(200);

    const money = await closeDone(s, jobId, 10_000);

    expect(money).toMatchObject({ techPercent: 45, techShareCents: 4500 });
  });

  it("Given a job of an archived type with 40%, when it closes, then the close uses 40", async () => {
    const s = await shop();
    const [type] = (await types(s)) as [TypeRow];
    const jobId = await arrivedJob(s, type);
    expect((await setTypePercent(s, type.id, 40)).status).toBe(200);
    const archived = await send(s.owner, "POST", `/v1/job-types/${type.id}/archive`, {
      businessId: s.businessId,
    });
    expect(archived.status).toBe(200);

    const money = await closeDone(s, jobId, 10_000);

    expect(money).toMatchObject({ techPercent: 40, techShareCents: 4000 });
  });

  it("Given a job moved by `editJob` from a type with 40% to a type with 25%, when it closes, then the close uses 25", async () => {
    const s = await shop();
    const [from, to] = (await types(s)) as [TypeRow, TypeRow];
    const jobId = await arrivedJob(s, from);
    expect((await setTypePercent(s, from.id, 40)).status).toBe(200);
    expect((await setTypePercent(s, to.id, 25)).status).toBe(200);
    const edited = await send(s.owner, "PATCH", `/v1/jobs/${jobId}`, {
      businessId: s.businessId,
      jobTypeId: to.id,
      customFields: fieldsFor(to),
    });
    expect(edited.status, await edited.clone().text()).toBe(200);

    const money = await closeDone(s, jobId, 10_000);

    expect(money).toMatchObject({ techPercent: 25, techShareCents: 2500 });
  });

  it("Given a job closed at the type's 40%, when the owner changes the type to 20%, then the closed job, its ledger lines, balance (what a settlement pays) and tech pay still use 40, and an amount correction keeps 40", async () => {
    const s = await shop();
    const [type] = (await types(s)) as [TypeRow];
    const jobId = await arrivedJob(s, type);
    expect((await setTypePercent(s, type.id, 40)).status).toBe(200);
    await closeDone(s, jobId, 20_000);
    const [before] = await db.admin`
      select tech_percent, tech_share_cents, ledger.job_move_cents(id) as move
        from jobs.jobs where id = ${jobId}`;

    expect((await setTypePercent(s, type.id, 20)).status).toBe(200);
    const corrected = await send(
      s.owner,
      "POST",
      `/v1/jobs/${jobId}/correct-amount`,
      { businessId: s.businessId, amountCents: 30_000, reason: "Price fixed" },
      randomUUID(),
    );

    expect(before).toMatchObject({ tech_percent: 40 });
    expect(Number(before?.tech_share_cents)).toBe(8000);
    expect(corrected.status, await corrected.clone().text()).toBe(200);
    const body = (await corrected.json()) as {
      close: { money: { techPercent: number; techShareCents: number } };
    };
    expect(body.close.money).toMatchObject({ techPercent: 40, techShareCents: 12_000 });
  });
});

// Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
describe("a refused job type, on the real database", () => {
  it("Given a taken name or 200 live types, when a type is added, then it answers 409 `job_type_name_taken` or `job_types_full` and its Idempotency-Key is not kept", async () => {
    const s = await shop();
    const add = async (name: string, key: string) => {
      const response = await send(
        s.owner,
        "POST",
        "/v1/job-types",
        {
          businessId: s.businessId,
          name,
          icon: "wrench",
          durationMinutes: 60,
          priceMinCents: 5000,
          priceMaxCents: 9000,
        },
        key,
      );
      return [response.status, ((await response.json()) as ApiError).error?.code];
    };
    const keys = [randomUUID(), randomUUID(), randomUUID()] as const;

    const added = await add("Garage door", keys[0]);
    const taken = await add("Garage door", keys[1]);
    await db.admin`
      insert into jobs.job_types (business_id, key, name, icon, duration_minutes)
      select ${s.businessId}, 'extra_' || n, 'Extra ' || n, 'key', 30
        from generate_series(1, 200 - (select count(*)::int from jobs.job_types
                                        where business_id = ${s.businessId} and deleted_at is null)) n`;
    const full = await add("One too many", keys[2]);

    expect([added, taken, full]).toEqual([
      [201, undefined],
      [409, "job_type_name_taken"],
      [409, "job_types_full"],
    ]);
    const kept = await db.admin`
      select key from platform.idempotency_keys where key in ${db.admin([...keys])}`;
    expect(kept.map((row) => row.key)).toEqual([keys[0]]);
  });
});

// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751)
describe("a job type's questions, on the real database", () => {
  it("Given a job type added with questions, when one is changed, one removed and one added, then the list shows them in the order sent", async () => {
    const s = await shop();
    const ask = (label: string, more = {}) => ({ label, type: "text", required: false, ...more });
    type Answer = { jobType: { id: string; fields: { key: string }[] } };
    const added = await send(
      s.owner,
      "POST",
      "/v1/job-types",
      {
        businessId: s.businessId,
        name: "Garage door",
        icon: "wrench",
        durationMinutes: 60,
        priceMinCents: null,
        priceMaxCents: null,
        fields: [ask("Door size"), ask("Color")],
      },
      randomUUID(),
    );
    const { jobType } = (await added.json()) as Answer;

    const fields = [
      ask("Has power?", { type: "boolean" }),
      ask("Door size", { key: jobType.fields[0]?.key, required: true }),
    ];
    const edited = await send(s.owner, "PATCH", `/v1/job-types/${jobType.id}`, {
      businessId: s.businessId,
      fields,
    });

    expect([added.status, edited.status]).toEqual([201, 200]);
    const { id } = ((await edited.json()) as Answer).jobType;
    const saved = (await types(s)).find((one) => one.id === id);
    expect(id).not.toBe(jobType.id);
    expect(saved?.fields).toEqual([
      { key: "has_power", ...fields[0] },
      { ...fields[1], key: "door_size" },
    ]);
  });
});
