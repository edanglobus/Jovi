// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866): the close, the next job's two pages and
// Remove, through the routes on a real database. Who may read and remove: next_time_notes.sql.
import { randomUUID } from "node:crypto";
import type { JobDetail, JobWork } from "@jovi/shared";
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

const NOTE = "Side gate sticks, lift it.";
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

/** An owner, a tech, and two jobs of the tech for one customer at one address. */
async function shop() {
  const ownerId = await db.signUp("+15125568001");
  const businessId = randomUUID();
  await send(await tokenOf(ownerId), "POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  const owner = await tokenOf(ownerId);
  const techPhone = "+15125568002";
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
        phone: "+15125568003",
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
  return { businessId, owner, tech, first: await arrived(), next: await arrived() };
}

it("given a close with a note sent twice, when the next job there is opened by the tech and the owner, then both read one note, and once removed neither does", async () => {
  const { businessId, owner, tech, first, next } = await shop();
  const at = `?businessId=${businessId}`;
  const read = async () => {
    const work = await send(tech, "GET", `/v1/jobs/${next}/work${at}`);
    const detail = await send(owner, "GET", `/v1/jobs/${next}${at}`);
    return {
      tech: ((await work.json()) as JobWork).nextTimeNote,
      owner: ((await detail.json()) as { job: JobDetail }).job.nextTimeNote,
    };
  };
  const key = randomUUID();
  const close = () =>
    send(
      tech,
      "POST",
      `/v1/jobs/${first}/close`,
      {
        businessId,
        result: "done",
        amountCents: 20_000,
        parts: [],
        paymentMethod: "cash",
        paidTo: "tech",
        nextTimeNote: `  ${NOTE} `,
      },
      key,
    );

  const before = await read();
  const sent = [await close(), await close()];
  const notes = await db.admin`select id from jobs.next_time_notes where job_id = ${first}`;
  const seen = await read();
  const gone = await send(owner, "DELETE", `/v1/next-time-notes/${notes[0]?.id}${at}`);
  const after = await read();
  const unknown = await send(owner, "DELETE", `/v1/next-time-notes/${randomUUID()}${at}`);

  expect(before).toEqual({ tech: null, owner: null });
  expect(sent.map(({ status }) => status)).toEqual([200, 200]);
  expect(notes).toHaveLength(1);
  expect(seen.tech).toMatchObject({ text: NOTE, isMine: true });
  expect(seen.owner).toMatchObject({ text: NOTE, isMine: false });
  expect(gone.status).toBe(204);
  expect(after).toEqual({ tech: null, owner: null });
  expect(unknown.status).toBe(404);
});
