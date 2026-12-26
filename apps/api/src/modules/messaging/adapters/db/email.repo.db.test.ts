// Spec: agent-os/specs/2026-12-19-0026-on-the-way-email (B128). Runs with `pnpm test:db`: a job
// moved On the way through the real route writes JobMovedOnTheWay, and the outbox delivers it to
// the messaging listener, which reads messaging.on_the_way_email and sends through the email port.
// The SQL rules are in supabase/tests/on_the_way_email.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFakeEmailSender,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512561${String(2800 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(method === "POST" && path === "/v1/jobs"
        ? { "idempotency-key": (body as { id: string }).id }
        : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/**
 * Lock Pros (with a postal address), its tech Dani (joined by invite) and an accepted job of
 * Dani's for a customer who gave carla@example.com.
 */
async function acceptedJobOfDani(app: App) {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  const created = await send(app, (await db.tokenFor(ownerId)).bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lock Pros",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_unit = 'Suite 2', address_city = 'Austin',
           address_region = 'TX', address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const owner = (await db.tokenFor(ownerId)).bearer;

  const daniPhone = nextPhone();
  const daniId = await db.signUp(daniPhone);
  const invite = await send(app, owner, "POST", "/v1/invites", {
    businessId,
    phone: daniPhone,
    name: "Dani",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(app, (await db.tokenFor(daniId)).bearer, "POST", "/v1/invites/join", {
    token,
  });
  expect(joined.status).toBe(200);
  await db.admin`update identity.users set name = 'Dani' where id = ${daniId}`;
  const dani = (await db.tokenFor(daniId)).bearer;

  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb
     order by sort limit 1`;
  const jobId = randomUUID();
  const job = await send(app, owner, "POST", "/v1/jobs", {
    id: jobId,
    businessId,
    phone: "+15125612899",
    address: "1 Main St",
    jobTypeId: type?.id,
    customFields: {},
    allowOpenJob: true,
    customerEmail: "carla@example.com",
  });
  expect(job.status).toBe(201);
  const assigned = await send(app, owner, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId,
    techId: daniId,
    allowOverlap: true,
  });
  expect(assigned.status).toBe(200);
  return { businessId, jobId, dani };
}

const moveOnTheWay = (app: App, s: { businessId: string; jobId: string; dani: string }) =>
  send(app, s.dani, "POST", `/v1/jobs/${s.jobId}/status`, {
    businessId: s.businessId,
    status: "on_the_way",
  });

const onTheWayRows = (jobId: string) => db.admin<
  { state: string; attempts: number; event_id: string }[]
>`
  select state, attempts, payload ->> 'eventId' as event_id from platform.outbox
   where name = 'JobMovedOnTheWay' and payload ->> 'jobId' = ${jobId}`;

describe("on the way email on a real database (B128)", () => {
  it('Given a customer with an email and a tech named Dani in business "Lock Pros", when the job moves on the way and the outbox delivers JobMovedOnTheWay, then one email goes to that address with subject "Dani from Lock Pros is on the way" and the key of the new job event', async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await acceptedJobOfDani(app);
    const moved = await moveOnTheWay(app, s);

    await app.outbox.deliverDue();

    expect(moved.status).toBe(200);
    const [event] = await db.admin<{ id: string }[]>`
      select id from jobs.job_events where job_id = ${s.jobId} and to_status = 'on_the_way'`;
    expect(await onTheWayRows(s.jobId)).toEqual([
      { state: "delivered", attempts: 1, event_id: event?.id },
    ]);
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]).toMatchObject({
      to: "carla@example.com",
      subject: "Dani from Lock Pros is on the way",
      senderName: "Lock Pros",
      idempotencyKey: expect.stringMatching(new RegExp(`^on-the-way-${event?.id}-[0-9a-f]{16}$`)),
    });
  });

  it("Given the move to on_the_way, when the email port is down, then the move still answers moved (the email never blocks the status)", async () => {
    const down: EmailSender = {
      send: async () => {
        throw new EmailSendFailed("unavailable", 503);
      },
    };
    const app = db.app({ email: down } as Parameters<TestDb["app"]>[0]);
    const s = await acceptedJobOfDani(app);

    const moved = await moveOnTheWay(app, s);
    await app.outbox.deliverDue();

    expect(moved.status).toBe(200);
    const [job] = await db.admin<{ status: string }[]>`
      select status from jobs.jobs where id = ${s.jobId}`;
    expect(job?.status).toBe("on_the_way");
    // The listener threw, so the outbox keeps the row for a retry.
    expect(
      (await onTheWayRows(s.jobId)).map(({ state, attempts }) => ({ state, attempts })),
    ).toEqual([{ state: "waiting", attempts: 1 }]);
  });
});
