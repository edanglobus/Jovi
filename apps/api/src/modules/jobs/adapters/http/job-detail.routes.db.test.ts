// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273, acceptance "Job detail" and
// "Permissions" on a real database). The function itself is in supabase/tests/job_detail.sql.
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
const nextPhone = () => `+1512559${String(2730 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** An owner with a new business; the token is taken again so it holds the business. */
async function ownerOf(name: string) {
  const owner = await person();
  const businessId = randomUUID();
  const created = await send(owner.app, owner.bearer, "POST", "/v1/businesses", {
    id: businessId,
    name,
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  return { businessId, owner: { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer } };
}

/** A job of the business's first job type with its own length. */
async function jobWithLength(owner: Person, businessId: string, durationMinutes: number) {
  const [type] = await db.admin`
    select id, fields, duration_minutes from jobs.job_types
     where business_id = ${businessId} and deleted_at is null order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const job = await send(owner.app, owner.bearer, "POST", "/v1/jobs", {
    id: jobId,
    businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    customFields,
    durationMinutes,
  });
  expect(job.status, await job.clone().text()).toBe(201);
  return { jobId, jobTypeId: type?.id as string, typeMinutes: type?.duration_minutes as number };
}

const detailOf = async (caller: Person, businessId: string, jobId: string) =>
  send(caller.app, caller.bearer, "GET", `/v1/jobs/${jobId}?businessId=${businessId}`);

describe("owner job detail for the edit screens against the real database (B273)", () => {
  it("Given a Rekey job (type 60 min) with length 90, when the owner reads getJobDetail, then the answer has its jobTypeId, durationMinutes 90 and jobType.durationMinutes 60", async () => {
    const { businessId, owner } = await ownerOf("Lone Star Locks");
    const { jobId, jobTypeId } = await jobWithLength(owner, businessId, 90);
    await db.admin`update jobs.job_types set duration_minutes = 60 where id = ${jobTypeId}`;

    const answer = await detailOf(owner, businessId, jobId);

    expect(answer.status, await answer.clone().text()).toBe(200);
    const { job } = (await answer.json()) as {
      job: { jobTypeId: string; durationMinutes: number; jobType: { durationMinutes: number } };
    };
    expect([job.jobTypeId, job.durationMinutes, job.jobType.durationMinutes]).toEqual([
      jobTypeId,
      90,
      60,
    ]);
  }, 60_000);

  it("Given a job whose job type was edited later (a new type row, B112), when the owner reads it, then jobTypeId and jobType.durationMinutes are the job's own type row's", async () => {
    const { businessId, owner } = await ownerOf("Hill Country Keys");
    const { jobId, jobTypeId, typeMinutes } = await jobWithLength(owner, businessId, 90);
    const renamed = await send(owner.app, owner.bearer, "PATCH", `/v1/job-types/${jobTypeId}`, {
      businessId,
      name: "Rekey plus",
    });
    expect(renamed.status, await renamed.clone().text()).toBe(200);
    const { jobType: fresh } = (await renamed.json()) as { jobType: { id: string } };
    expect(fresh.id).not.toBe(jobTypeId);
    await db.admin`update jobs.job_types set duration_minutes = ${typeMinutes + 30} where id = ${fresh.id}`;

    const answer = await detailOf(owner, businessId, jobId);

    expect(answer.status, await answer.clone().text()).toBe(200);
    const { job } = (await answer.json()) as {
      job: { jobTypeId: string; jobType: { durationMinutes: number } };
    };
    expect([job.jobTypeId, job.jobType.durationMinutes]).toEqual([jobTypeId, typeMinutes]);
  }, 60_000);

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B992)
  it("Given a job the owner canceled with a reason, when they read it, then the answer says why; an open job has none", async () => {
    const { businessId, owner } = await ownerOf("Cedar Park Locks");
    const { jobId } = await jobWithLength(owner, businessId, 30);
    const reasonOf = async () => {
      const answer = await detailOf(owner, businessId, jobId);
      return ((await answer.json()) as { job: { cancelReason: string | null } }).job.cancelReason;
    };
    expect(await reasonOf()).toBeNull();

    const canceled = await send(owner.app, owner.bearer, "POST", `/v1/jobs/${jobId}/cancel`, {
      businessId,
      reason: "The customer found a spare key",
    });

    expect(canceled.status, await canceled.clone().text()).toBe(200);
    expect(await reasonOf()).toBe("The customer found a spare key");
  }, 60_000);

  it("Given an owner of business A, when the edit sends a job of business B, then the API answers 404 and the job is unchanged", async () => {
    const a = await ownerOf("A Locks");
    const b = await ownerOf("B Locks");
    const { jobId } = await jobWithLength(b.owner, b.businessId, 90);
    const [before] =
      await db.admin`select scheduled_at, duration_minutes from jobs.jobs where id = ${jobId}`;

    const answer = await send(a.owner.app, a.owner.bearer, "PATCH", `/v1/jobs/${jobId}`, {
      businessId: a.businessId,
      durationMinutes: 120,
    });

    expect(answer.status, await answer.clone().text()).toBe(404);
    const [after] =
      await db.admin`select scheduled_at, duration_minutes from jobs.jobs where id = ${jobId}`;
    expect(after).toEqual(before);
  }, 60_000);

  it("Given a tech, when they call getJobDetail, then they get 403 (no job.view_all), so they never see the new fields", async () => {
    const { businessId, owner } = await ownerOf("Tech Locks");
    const { jobId } = await jobWithLength(owner, businessId, 90);
    const tech = await person();
    const [phone] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const invite = await send(owner.app, owner.bearer, "POST", "/v1/invites", {
      businessId,
      phone: `+${phone?.phone}`,
      name: "Ann",
    });
    expect(invite.status).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    const joined = await send(tech.app, tech.bearer, "POST", "/v1/invites/join", { token });
    expect(joined.status).toBe(200);
    const ann: Person = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };

    const answer = await detailOf(ann, businessId, jobId);

    expect(answer.status).toBe(403);
    expect(await answer.text()).not.toMatch(/durationMinutes|jobTypeId/);
  }, 60_000);
});
