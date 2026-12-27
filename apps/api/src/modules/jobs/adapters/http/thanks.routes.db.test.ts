// Spec: agent-os/specs/2026-12-27-1520-nice-work (B867): send, the owner's page, the tech's Today and Got it,
// through the routes on a real database. Who may and what counts: nice_work.sql.
import { randomUUID } from "node:crypto";
import type { JobDetail, MyThanks } from "@jovi/shared";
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

it("given a done job, when the owner thanks the tech, then the tech reads it until Got it and the owner sees that", async () => {
  const { businessId, owner, tech, jobId } = await shop();
  const detail = async () => {
    const read = await send(owner, "GET", `/v1/jobs/${jobId}?businessId=${businessId}`);
    return ((await read.json()) as { job: JobDetail }).job.thanks;
  };
  const mine = async (bearer: string) => {
    const read = await send(bearer, "GET", "/v1/my-thanks");
    return ((await read.json()) as { thanks: MyThanks[] }).thanks;
  };
  const give = (bearer: string, text?: string) =>
    send(bearer, "POST", `/v1/jobs/${jobId}/thanks`, { businessId, ...(text && { text }) });

  const before = await detail();
  const byTech = await give(tech, "Me");
  const sent = [await give(owner, " Thank you, Ann. "), await give(owner, "Thank you, Ann.")];
  const other = await give(owner);
  const [got] = await mine(tech);
  const owners = await mine(owner);
  const unread = await detail();
  const seen = `/v1/my-thanks/${got?.id}/seen`;
  const notTheirs = await send(owner, "POST", seen);
  const gotIt = await send(tech, "POST", seen);
  const after = await mine(tech);
  const read = await detail();

  expect(before).toEqual({ jobsDone: null, sent: null });
  expect(byTech.status).toBe(403);
  expect(sent.map(({ status }) => status)).toEqual([204, 204]);
  expect(other.status).toBe(409);
  expect(await other.json()).toMatchObject({ error: { code: "already_thanked" } });
  expect(got).toMatchObject({ text: "Thank you, Ann.", jobTypeName: "Lockout", jobsDone: null });
  expect(JSON.stringify(got)).not.toMatch(/Main St|5569999/);
  expect(owners).toEqual([]);
  expect(unread?.sent).toMatchObject({ text: "Thank you, Ann.", seenAt: null, isMine: true });
  expect(notTheirs.status).toBe(404);
  expect(gotIt.status).toBe(204);
  expect(after).toEqual([]);
  expect(read?.sent?.seenAt).toEqual(expect.any(String));
});

it("given the tech is being erased, when the owner sends words at that moment, then the send waits and nothing is kept", async () => {
  const { businessId, owner, techId, jobId } = await shop();

  const give = await db.admin.begin(async (tx) => {
    await tx`select identity.erase_member_data(${businessId}, ${techId}, now())`;
    const sending = Promise.resolve(
      send(owner, "POST", `/v1/jobs/${jobId}/thanks`, { businessId, text: "Thank you, Ann." }),
    );
    const early = await Promise.race([
      sending.then(() => "answered"),
      new Promise((done) => setTimeout(() => done("waits"), 500)),
    ]);
    return { early, sending };
  });
  const answer = await give.sending;
  const kept = await db.admin`select 1 from jobs.thanks where job_id = ${jobId}`;

  expect(give.early).toBe("waits");
  expect(answer.status).toBe(409);
  expect(kept).toHaveLength(0);
});
