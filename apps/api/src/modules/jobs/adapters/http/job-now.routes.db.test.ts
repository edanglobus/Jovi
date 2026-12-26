// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764): POST /v1/jobs/{jobId}/now on a real
// Postgres. Every rule of the change itself is in supabase/tests/do_job_now.sql.
import { randomUUID } from "node:crypto";
import type { ApiError, MySchedule } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

interface Person {
  userId: string;
  bearer: string;
}

let db: TestDb;
let app: ReturnType<TestDb["app"]>;
let s: Awaited<ReturnType<typeof shop>>;

beforeAll(async () => {
  db = await startTestDb();
  app = db.app();
  s = await shop();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

const post = (who: Person, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${who.bearer}` },
    body: JSON.stringify(body),
  });

/** Posts a step a test only needs done; answers its body. */
async function done<T = unknown>(who: Person, path: string, body: unknown): Promise<T> {
  const response = await post(who, path, body);
  expect(response.ok, await response.clone().text()).toBe(true);
  return (await response.json()) as T;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

/** A token taken after joining, so it holds the business. */
const signedInAgain = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

async function business() {
  const owner = await person();
  const businessId = randomUUID();
  await done(owner, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  return { businessId, owner: await signedInAgain(owner) };
}

/** Olive's business, where she works as a tech too, with techs Ann and Mike; and Bob's business. */
async function shop() {
  const { businessId, owner: olive } = await business();
  const join = async (name: string) => {
    const tech = await person();
    const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const { token } = await done<{ token: string }>(olive, "/v1/invites", {
      businessId,
      phone: `+${row?.phone}`,
      name,
    });
    await done(tech, "/v1/invites/join", { token });
    return signedInAgain(tech);
  };
  return {
    businessId,
    olive,
    ann: await join("Ann"),
    mike: await join("Mike"),
    other: await business(),
  };
}

const TOMORROW = new Date(Date.now() + 24 * 3_600_000).toISOString();

/** A new job of a business, with nobody on it. */
async function newJob(businessId: string, owner: Person) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await done(owner, "/v1/jobs", {
    id: jobId,
    businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    scheduledAt: TOMORROW,
    customFields,
  });
  return jobId;
}

/** Olive's new job for tomorrow, given to a tech. */
async function jobOf(tech: Person) {
  const jobId = await newJob(s.businessId, s.olive);
  await done(s.olive, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: tech.userId,
    allowOverlap: true,
  });
  return jobId;
}

const doNow = (who: Person, jobId: string, tech: Person, parts: object = {}) =>
  post(who, `/v1/jobs/${jobId}/now`, { businessId: s.businessId, techId: tech.userId, ...parts });

async function startOf(jobId: string) {
  const [job] = await db.admin`select scheduled_at from jobs.jobs where id = ${jobId}`;
  return new Date(job?.scheduled_at).getTime();
}

async function expectError(response: Response, status: number, code: string) {
  expect(response.status, await response.clone().text()).toBe(status);
  const { error } = (await response.json()) as ApiError;
  expect(error.code).toBe(code);
  return error;
}

describe("POST /v1/jobs/{jobId}/now", () => {
  it("Given a real database, when a tech does their job now, then their schedule has it today", async () => {
    const jobId = await jobOf(s.mike);

    const response = await doNow(s.mike, jobId, s.mike);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ techNotified: false });
    const read = await app.request("/v1/my-schedule?days=1", {
      headers: { authorization: `Bearer ${s.mike.bearer}` },
    });
    const { jobs } = (await read.json()) as MySchedule;
    expect(jobs.map((job) => job.id)).toContain(jobId);
  });

  it("Given an owner and Ann's job tomorrow, when they do it now, then Ann is told", async () => {
    const response = await doNow(s.olive, await jobOf(s.ann), s.ann, { allowOverlap: true });

    expect(await response.json()).toEqual({ techNotified: true });
  });

  it("Given the tech has another job at this time, then 409 `tech_busy` with its id and nothing changes", async () => {
    const [first, second] = [await jobOf(s.olive), await jobOf(s.olive)];
    await done(s.olive, `/v1/jobs/${first}/now`, {
      businessId: s.businessId,
      techId: s.olive.userId,
    });

    const response = await doNow(s.olive, second, s.olive);

    const error = await expectError(response, 409, "tech_busy");
    expect(error.details).toEqual([{ path: "busyJobIds", message: first }]);
    expect(await startOf(second)).toBe(Date.parse(TOMORROW));
  });

  it("Given a new job, another tech's id, another tech or another business, then it is refused", async () => {
    const open = await newJob(s.businessId, s.olive);
    const mikes = await jobOf(s.mike);
    const others = await newJob(s.other.businessId, s.other.owner);

    await expectError(await doNow(s.olive, open, s.olive), 409, "illegal_status_change");
    await expectError(await doNow(s.olive, mikes, s.ann), 409, "job_tech_changed");
    await expectError(await doNow(s.ann, mikes, s.mike), 404, "not_found");
    await expectError(await doNow(s.olive, others, s.olive), 404, "not_found");
    await expectError(
      await doNow(s.olive, others, s.olive, { businessId: s.other.businessId }),
      404,
      "not_found",
    );
    expect(await startOf(mikes)).toBe(Date.parse(TOMORROW));
  });
});
