// Spec: agent-os/specs/2027-01-02-1030-source-after-close (B1050): the source of a closed job, through the route
// on a real database. Who may: job_source.sql.
import { randomUUID } from "node:crypto";
import type { JobDetail, OwnerInsights } from "@jovi/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let app: ReturnType<TestDb["app"]>;

beforeAll(async () => {
  db = await startTestDb();
  app = db.app({ db: db.openDb(2) });
}, 60_000);
afterAll(async () => {
  await db?.stop();
});

const tokenOf = async (userId: string) => (await db.tokenFor(userId)).bearer;

const send = (
  bearer: string,
  method: string,
  path: string,
  body?: object,
  key: string = randomUUID(),
) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(body && { "idempotency-key": key }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });

let phones = 5_125_569_000;
const nextPhone = () => `+1${++phones}`;

/** An owner, a tech, and a job of the tech that is done. */
async function shop() {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  await send(await tokenOf(ownerId), "POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  const owner = await tokenOf(ownerId);
  const techPhone = nextPhone();
  const techId = await db.signUp(techPhone);
  const invited = await send(owner, "POST", "/v1/invites", {
    businessId,
    phone: techPhone,
    name: "Ann",
  });
  const { token } = (await invited.json()) as { token: string };
  await send(await tokenOf(techId), "POST", "/v1/invites/join", { token });
  const tech = await tokenOf(techId);
  const [type] = await db.admin<{ id: string }[]>`
    insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
    values (${randomUUID()}, ${businessId}, 'plain', 'Lockout', 'key', 30) returning id`;

  const arrived = async () => {
    const id = randomUUID();
    const steps = [
      await send(owner, "POST", "/v1/jobs", {
        id,
        businessId,
        phone: "+15125569999",
        address: "1 Main St, Austin",
        jobTypeId: type?.id,
        urgent: true,
        allowOpenJob: true,
      }),
      await send(owner, "POST", `/v1/jobs/${id}/assign`, {
        businessId,
        techId,
        allowOverlap: true,
      }),
      await send(tech, "POST", `/v1/jobs/${id}/status`, { businessId, status: "on_the_way" }),
      await send(tech, "POST", `/v1/jobs/${id}/status`, { businessId, status: "arrived" }),
    ];
    expect(steps.map(({ status }) => status)).toEqual([201, 200, 200, 200]);
    return id;
  };
  const jobId = await arrived();
  const closed = await send(tech, "POST", `/v1/jobs/${jobId}/close`, {
    businessId,
    result: "done",
    amountCents: 20_000,
    parts: [],
    paymentMethod: "cash",
    paidTo: "tech",
  });
  expect(closed.status).toBe(200);
  return { businessId, owner, tech, techId, jobId };
}

it("given a closed job, when the owner or its tech sets the source, then the job's page has it and the money stays", async () => {
  const { businessId, owner, tech, jobId } = await shop();
  const put = (bearer: string, leadSource: string | null) =>
    send(bearer, "PUT", `/v1/jobs/${jobId}/source`, { businessId, leadSource });
  const source = async () => {
    const read = await send(owner, "GET", `/v1/jobs/${jobId}?businessId=${businessId}`);
    return ((await read.json()) as { job: JobDetail }).job.leadSource;
  };
  const money = async () =>
    (await send(owner, "GET", `/v1/jobs/${jobId}/money?businessId=${businessId}`)).json();
  const before = await money();

  expect((await put(tech, "google")).status).toBe(204);
  expect(await source()).toBe("google");
  expect((await put(owner, "yelp")).status).toBe(204);
  expect(await source()).toBe("yelp");
  expect((await put(owner, "radio")).status).toBe(400);
  expect(await source()).toBe("yelp");
  expect((await put(owner, null)).status).toBe(204);
  expect(await source()).toBeNull();
  expect(await money()).toEqual(before);
});

it("given a job with a new source, when the owner opens the month's numbers, then it counts there", async () => {
  const { businessId, owner, jobId } = await shop();
  await send(owner, "PUT", `/v1/jobs/${jobId}/source`, { businessId, leadSource: "referral" });
  const read = await send(owner, "GET", `/v1/insights/owner?businessId=${businessId}`);
  const { leadSources } = (await read.json()) as OwnerInsights;
  expect(leadSources.rows).toEqual([
    expect.objectContaining({ leadSource: "referral", jobsDone: 1 }),
  ]);
});

it("given somebody else's job, or no such job, then 404", async () => {
  const mine = await shop();
  const other = await shop();
  const body = { businessId: mine.businessId, leadSource: "google" };
  const path = `/v1/jobs/${mine.jobId}/source`;
  const answers = [
    await send(other.owner, "PUT", path, body),
    await send(mine.owner, "PUT", `/v1/jobs/${randomUUID()}/source`, body),
  ];
  expect(answers.map(({ status }) => status)).toEqual([404, 404]);
});
