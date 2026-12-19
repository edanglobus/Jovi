// Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133): who sees the saved customer
// email on the work view (#310). Only the tech who created the job reads it back.
import { randomUUID } from "node:crypto";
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
const nextPhone = () => `+1512557${String(3000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

const post = (who: Person, path: string, body: unknown) =>
  who.app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${who.bearer}` },
    body: JSON.stringify(body),
  });

const work = (who: Person, businessId: string, jobId: string) =>
  who.app.request(`/v1/jobs/${jobId}/work?businessId=${businessId}`, {
    headers: { authorization: `Bearer ${who.bearer}` },
  });

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

async function business(owner: Person) {
  const businessId = randomUUID();
  const created = await post(owner, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  return { businessId, owner: { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer } };
}

async function joinTech(owner: Person, businessId: string, name: string): Promise<Person> {
  const tech = await person();
  const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(owner, "/v1/invites", { businessId, phone: `+${row?.phone}`, name });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  expect((await post(tech, "/v1/invites/join", { token })).status).toBe(200);
  return { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
}

/** Olive owns the shop; Ann and Dan are its techs. */
async function shop() {
  const { businessId, owner } = await business(await person());
  const ann = await joinTech(owner, businessId, "Ann");
  const dan = await joinTech(owner, businessId, "Dan");
  return { businessId, owner, ann, dan };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A job the owner sends, given to `tech`; `createdBy` stands in for the tech who made it. */
async function activeJob(
  s: Shop,
  options: { tech: Person; createdBy: Person; customerEmail?: string },
) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.owner, "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Dana",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    customFields,
    ...(options.customerEmail ? { customerEmail: options.customerEmail } : {}),
  });
  expect(created.status, await created.clone().text()).toBe(201);
  await db.admin`update jobs.jobs set created_by = ${options.createdBy.userId} where id = ${jobId}`;
  const assigned = await post(s.owner, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: options.tech.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  return jobId;
}

const customerOf = async (response: Response) =>
  ((await response.json()) as { customer: Record<string, unknown> }).customer;

describe("GET /v1/jobs/{jobId}/work customer email (database)", () => {
  it("Given a tech who created their own job and its customer has a saved email, when they open the work view, then customer.email is that email", async () => {
    const s = await shop();
    const jobId = await activeJob(s, {
      tech: s.ann,
      createdBy: s.ann,
      customerEmail: "dana@example.com",
    });

    const response = await work(s.ann, s.businessId, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await customerOf(response)).toHaveProperty("email", "dana@example.com");
  });

  it("Given a tech working a job the owner created and its customer has a saved email, when they open the work view, then customer.email is null", async () => {
    const s = await shop();
    const jobId = await activeJob(s, {
      tech: s.ann,
      createdBy: s.owner,
      customerEmail: "dana@example.com",
    });

    const response = await work(s.ann, s.businessId, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text).customer).toHaveProperty("email", null);
    expect(text).not.toContain("dana@example.com");
  });

  it("Given a tech who created their own job and its customer has no email, when they open the work view, then customer.email is null", async () => {
    const s = await shop();
    const jobId = await activeJob(s, { tech: s.ann, createdBy: s.ann });

    const response = await work(s.ann, s.businessId, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await customerOf(response)).toHaveProperty("email", null);
  });

  it("Given a tech who created a job that is now assigned to another tech, when the other tech opens the work view, then customer.email is null", async () => {
    const s = await shop();
    const jobId = await activeJob(s, {
      tech: s.dan,
      createdBy: s.ann,
      customerEmail: "dana@example.com",
    });

    const response = await work(s.dan, s.businessId, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text).customer).toHaveProperty("email", null);
    expect(text).not.toContain("dana@example.com");
  });

  it("Given business A's job created by a tech and a user of business B, when B opens its work view, then they get not_found and no email", async () => {
    const s = await shop();
    const jobId = await activeJob(s, {
      tech: s.ann,
      createdBy: s.ann,
      customerEmail: "dana@example.com",
    });
    const other = await business(await person());

    const asked = [
      await work(other.owner, s.businessId, jobId),
      await work(other.owner, other.businessId, jobId),
    ];

    for (const response of asked) {
      expect(response.status).toBe(404);
      const text = await response.text();
      expect(JSON.parse(text).error.code).toBe("not_found");
      expect(text).not.toContain("dana@example.com");
    }
  });
});
