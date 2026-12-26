// B686 acceptance "What the API answers" and "Permissions": `customerNotTold` in getJobWork and
// getJobDetail, through the real routes, outbox and listener on a real database. What saves the mark
// is in supabase/tests/customer_not_told.sql. Spec: agent-os/specs/2026-12-26-0012-customer-not-told
import { randomUUID } from "node:crypto";
import type { JobDetail, JobWork } from "@jovi/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../platform/testing";

let db: TestDb;
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

// The outbox claims any business's event, so one test's leftovers must not run in the next.
beforeEach(async () => {
  await db.admin`
    update platform.outbox set state = 'delivered', delivered_at = now() where state <> 'delivered'`;
});

/** What the email adapters throw (integrations/email/port.ts EmailSendFailed); this layer can't import it. */
const providerIsDown = () =>
  Object.assign(new Error("Email provider answered 503"), {
    name: "EmailSendFailed",
    reason: "unavailable",
    status: 503,
  });

/** One app and its email provider, which a test can take down. */
function makeWorld() {
  const provider = { isDown: false, sent: 0 };
  const email = {
    send: async () => {
      if (provider.isDown) throw providerIsDown();
      provider.sent += 1;
      return { providerMessageId: `fake-${provider.sent}` };
    },
  };
  return { app: db.app({ db: pool, email }), provider };
}
type World = ReturnType<typeof makeWorld>;

interface Person {
  userId: string;
  bearer: string;
  world: World;
}

let phoneCount = 0;
const nextPhone = () => `+1512568${String(6000 + phoneCount++).padStart(4, "0")}`;
const EMAIL = "kevin@example.com";

const call = (who: Person, method: string, path: string, body?: unknown, key?: string) =>
  who.world.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function ok<T = Record<string, unknown>>(
  asked: Response | Promise<Response>,
  status = 200,
): Promise<T> {
  const response = await asked;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}

async function person(world: World): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer, world };
}
const withNewToken = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

async function join(businessId: string, owner: Person, name: string) {
  const who = await person(owner.world);
  const [user] = await db.admin`select phone from auth.users where id = ${who.userId}`;
  const invite = { businessId, phone: `+${user?.phone}`, name };
  const { token } = await ok<{ token: string }>(call(owner, "POST", "/v1/invites", invite), 201);
  await ok(call(who, "POST", "/v1/invites/join", { token }));
  return withNewToken(who);
}

/** Olive's business with a postal address, so its emails can go, and her techs Dani and Mike. */
async function shop(world = makeWorld()) {
  const signedUp = await person(world);
  const businessId = randomUUID();
  const made = { id: businessId, name: "Lock Pros", timeZone: "America/Chicago" };
  await ok(call(signedUp, "POST", "/v1/businesses", { ...made, tradePack: "locksmith" }), 201);
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb
     order by sort limit 1`;
  const owner = await withNewToken(signedUp);
  const dani = await join(businessId, owner, "Dani");
  const mike = await join(businessId, owner, "Mike");
  return { businessId, typeId: type?.id as string, owner, dani, mike, world };
}
type Shop = Awaited<ReturnType<typeof shop>>;

const jobBody = (s: Shop, more: object = {}) => ({
  id: randomUUID(),
  businessId: s.businessId,
  phone: nextPhone(),
  customerName: "Kevin Brooks",
  address: "1 Main St, Austin",
  jobTypeId: s.typeId,
  customFields: {},
  ...more,
});

const assign = (s: Shop, jobId: string, tech: Person) =>
  ok(
    call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId: s.businessId,
      techId: tech.userId,
      allowOverlap: true,
    }),
  );

/** A job the owner made, accepted by `tech`. No email unless given. */
async function acceptedJob(s: Shop, tech: Person, customerEmail?: string) {
  const body = jobBody(s, { allowOpenJob: true, ...(customerEmail && { customerEmail }) });
  await ok(call(s.owner, "POST", "/v1/jobs", body), 201);
  await assign(s, body.id, tech);
  return body.id;
}

const move = (s: Shop, who: Person, jobId: string, status: "on_the_way" | "arrived") =>
  ok(call(who, "POST", `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status }));

/** The outbox runs, also a try that waits for its time. */
async function deliver(s: Shop) {
  await db.admin`
    update platform.outbox set next_try_at = now()
     where business_id = ${s.businessId} and state = 'waiting'`;
  await s.world.app.outbox.deliverDue();
}

/** On the way with the provider down: the first try failed, a next one waits. */
async function moveUntold(s: Shop, who: Person, jobId: string) {
  s.world.provider.isDown = true;
  await move(s, who, jobId, "on_the_way");
  await deliver(s);
  s.world.provider.isDown = false;
}

const askWork = (s: Shop, who: Person, jobId: string) =>
  call(who, "GET", `/v1/jobs/${jobId}/work?businessId=${s.businessId}`);
const askDetail = (s: Shop, who: Person, jobId: string) =>
  call(who, "GET", `/v1/jobs/${jobId}?businessId=${s.businessId}`);
const work = (s: Shop, who: Person, jobId: string) => ok<JobWork>(askWork(s, who, jobId));
const detail = async (s: Shop, who: Person, jobId: string) =>
  (await ok<{ job: JobDetail }>(askDetail(s, who, jobId))).job;
/** What the tech and the owner read now. */
const bothRead = async (s: Shop, jobId: string) => ({
  tech: (await work(s, s.dani, jobId)).customerNotTold,
  owner: (await detail(s, s.owner, jobId)).customerNotTold,
});

describe("what the API answers (B686)", () => {
  it("Given an untold move, when the tech reads their job (`getJobWork`), then `customerNotTold` is true; told, waiting for its first try, or accepted: false", async () => {
    const s = await shop();
    const read = async (jobId: string) => (await work(s, s.dani, jobId)).customerNotTold;
    const noEmail = await acceptedJob(s, s.dani);
    const withEmail = await acceptedJob(s, s.dani, EMAIL);

    const accepted = [await read(noEmail), await read(withEmail)];
    await move(s, s.dani, noEmail, "on_the_way");
    const untoldAtOnce = await read(noEmail);
    await move(s, s.dani, withEmail, "on_the_way");
    const waiting = await read(withEmail);
    s.world.provider.isDown = true;
    await deliver(s);
    const failedTry = await read(withEmail);
    s.world.provider.isDown = false;
    await deliver(s);
    const told = await read(withEmail);

    expect({ accepted, untoldAtOnce, waiting, failedTry, told }).toEqual({
      accepted: [false, false],
      untoldAtOnce: true,
      waiting: false,
      failedTry: true,
      told: false,
    });
    expect(s.world.provider.sent).toBe(1);
  });

  it("Given an untold move, when the owner reads the job (`getJobDetail`), then `customerNotTold` is true; on an arrived, done or canceled job it is false", async () => {
    const s = await shop();
    const read = async (jobId: string) => {
      const { status, customerNotTold } = await detail(s, s.owner, jobId);
      return [status, customerNotTold];
    };
    const closed = await acceptedJob(s, s.dani);
    const canceled = await acceptedJob(s, s.dani);
    await move(s, s.dani, closed, "on_the_way");
    await move(s, s.dani, canceled, "on_the_way");
    const { businessId } = s;
    const money = { result: "done", amountCents: 20_000, parts: [], paymentMethod: "card" };
    const reason = { businessId, reason: "Called off" };

    const seen = [await read(closed)];
    await move(s, s.dani, closed, "arrived");
    seen.push(await read(closed));
    const path = `/v1/jobs/${closed}/close`;
    await ok(call(s.dani, "POST", path, { businessId, ...money }, randomUUID()));
    seen.push(await read(closed));
    await ok(call(s.owner, "POST", `/v1/jobs/${canceled}/cancel`, reason));
    seen.push(await read(canceled));

    expect(seen).toEqual([
      ["on_the_way", true],
      ["arrived", false],
      ["done", false],
      ["canceled", false],
    ]);
  });

  it("Given an untold move, then taken back and on the way again with the email sent, then it is false", async () => {
    const s = await shop();
    const jobId = await acceptedJob(s, s.dani, EMAIL);
    await moveUntold(s, s.dani, jobId);
    const first = await bothRead(s, jobId);

    await ok(call(s.owner, "POST", `/v1/jobs/${jobId}/take-back`, { businessId: s.businessId }));
    await assign(s, jobId, s.dani);
    await move(s, s.dani, jobId, "on_the_way");
    const waiting = await bothRead(s, jobId);
    await deliver(s);
    const sent = await bothRead(s, jobId);

    expect(first).toEqual({ tech: true, owner: true });
    expect(waiting).toEqual({ tech: false, owner: false });
    expect(sent).toEqual({ tech: false, owner: false });
    expect(s.world.provider.sent).toBe(1);
  });

  it("Given an untold move and an email typed after it, then it stays true", async () => {
    const s = await shop();
    const jobId = await acceptedJob(s, s.dani);
    await move(s, s.dani, jobId, "on_the_way");
    await deliver(s);
    const customerId = (await detail(s, s.owner, jobId)).customer?.id;

    const typed = { businessId: s.businessId, email: EMAIL };
    await ok(call(s.owner, "PATCH", `/v1/customers/${customerId}`, typed));
    await deliver(s);

    expect(await bothRead(s, jobId)).toEqual({ tech: true, owner: true });
    expect(s.world.provider.sent).toBe(0);
  });
});

describe("who may know (B686)", () => {
  it("Given a job the tech added themselves, when they read it, then `customerNotTold` is false whether or not the customer has a saved email; the owner reads true", async () => {
    const s = await shop();
    const added = async (phone: string) => {
      const body = jobBody(s, { phone });
      await ok(call(s.dani, "POST", "/v1/own-jobs", body), 201);
      await moveUntold(s, s.dani, body.id);
      return body.id;
    };
    // The business knows the first customer, with an email. The second is new.
    const known = jobBody(s, { customerEmail: EMAIL });
    await ok(call(s.owner, "POST", "/v1/jobs", known), 201);

    const withEmail = await added(known.phone);
    const without = await added(nextPhone());

    expect(await bothRead(s, withEmail)).toEqual({ tech: false, owner: true });
    expect(await bothRead(s, without)).toEqual({ tech: false, owner: true });
  });

  it("Given an owner who added the job and works it, when they read it, then it is true", async () => {
    const s = await shop();
    const body = jobBody(s);
    await ok(call(s.owner, "POST", "/v1/own-jobs", body), 201);
    await move(s, s.owner, body.id, "on_the_way");

    const read = await work(s, s.owner, body.id);

    expect(read.customerNotTold).toBe(true);
  });

  it("Given `job.view_all` without `customer.view`, when they read the job, then it is false and `customer` is null", async () => {
    const s = await shop();
    const jobId = await acceptedJob(s, s.dani);
    await move(s, s.dani, jobId, "on_the_way");
    const joined = await join(s.businessId, s.owner, "Mia");
    await db.admin`
      with office as (
        insert into identity.roles (business_id, key, name)
        values (${s.businessId}, 'office', 'Office') returning id),
      allowed as (
        insert into identity.role_permissions (business_id, role_id, permission_key)
        select ${s.businessId}, id, 'job.view_all' from office)
      update identity.memberships set role_id = (select id from office)
       where business_id = ${s.businessId} and user_id = ${joined.userId}`;
    const mia = await withNewToken(joined);

    const { customer, customerNotTold } = await detail(s, mia, jobId);

    expect({ customer, customerNotTold }).toEqual({ customer: null, customerNotTold: false });
  });

  it("Given a tech, when they ask for another tech's job, or business A's owner for a job of business B, then they get 404", async () => {
    const world = makeWorld();
    const a = await shop(world);
    const b = await shop(world);
    const jobId = await acceptedJob(b, b.dani);
    await move(b, b.dani, jobId, "on_the_way");

    const asked = [
      await askWork(b, b.mike, jobId),
      await askWork(b, a.owner, jobId),
      await askDetail(b, a.owner, jobId),
      await askWork(a, a.owner, jobId),
      await askDetail(a, a.owner, jobId),
    ];

    expect(asked.map((one) => one.status)).toEqual([404, 404, 404, 404, 404]);
    for (const one of asked) expect(await one.text()).not.toContain("customerNotTold");
  });
});
