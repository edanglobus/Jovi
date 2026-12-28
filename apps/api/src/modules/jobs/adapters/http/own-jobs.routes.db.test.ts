// B435: a tech adds a job for a business, through the real routes on a real database. The rule that
// decides every detail: nothing the tech can read tells them whether the business already knew the
// customer. Rules checked in SQL only are in supabase/tests/{add_own_job,undo_own_job,
// job_added_notice}.sql. Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  type Job,
  type JobListItem,
  type JobWork,
  type ListedNotification,
  UNDO_ADD_TAKEN_SECONDS,
} from "@jovi/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createFakeMapsProvider, MapsUnavailable } from "../../../../integrations/maps";
import { createFakePushSender } from "../../../../integrations/push";
import { createFakeFileStorage } from "../../../../integrations/storage";
import {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

let db: TestDb;
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

// The worker claims any business's due item, so one test's leftovers must not run in the next.
beforeEach(async () => {
  await db.admin`update platform.queue set state = 'done', done_at = now() where state <> 'done'`;
});

const EMPTY_ID = "00000000-0000-0000-0000-000000000000";
const BROOKLYN = "fake-412-7th-ave";

/** One app with its own fakes: everyone in a test calls through it, and its queue runs. */
function makeWorld() {
  const email = createFakeEmailSender();
  const push = createFakePushSender();
  const maps = createFakeMapsProvider();
  const files = createFakeFileStorage();
  const paid: string[] = [];
  const state = { mapsDown: false };
  const app = db.app({
    db: pool,
    email,
    push,
    maps: {
      ...maps,
      resolve: async (input: Parameters<typeof maps.resolve>[0]) => {
        paid.push(input.placeId);
        if (state.mapsDown) throw new MapsUnavailable("unavailable");
        return maps.resolve(input);
      },
    },
    storageWriter: {
      // Storage as it behaves: a saved file is a row in storage.objects.
      put: async (input: Parameters<typeof files.put>[0]) => {
        await files.put(input);
        await db.admin`
          insert into storage.objects (bucket_id, name) values (${input.bucket}, ${input.path})
          on conflict (bucket_id, name) do nothing`;
      },
    },
  });
  return { app, email, push, paid, state };
}
type World = ReturnType<typeof makeWorld>;

interface Person {
  userId: string;
  bearer: string;
  world: World;
}

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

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
  return (status === 204 ? undefined : await response.json()) as T;
}

/** A refusal of the route itself: "No such route" has another message, so it never passes. */
async function refused(asked: Response | Promise<Response>, status: number, code: string) {
  const response = await asked;
  const text = await response.clone().text();
  expect(response.status, text).toBe(status);
  const { error } = (await response.json()) as ApiError;
  expect(error.code, text).toBe(code);
  expect(error.message).not.toBe("No such route");
  return error;
}

async function person(world: World): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer, world };
}
const withNewToken = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

async function join(businessId: string, owner: Person, who: Person, name: string) {
  const [user] = await db.admin`select phone from auth.users where id = ${who.userId}`;
  const invite = { businessId, phone: `+${user?.phone}`, name };
  const { token } = await ok<{ token: string }>(call(owner, "POST", "/v1/invites", invite), 201);
  await ok(call(who, "POST", "/v1/invites/join", { token }));
  return withNewToken(who);
}

async function newBusiness(owner: Person, name: string) {
  const businessId = randomUUID();
  const body = { id: businessId, name, timeZone: "America/Chicago", tradePack: "locksmith" };
  await ok(call(owner, "POST", "/v1/businesses", body), 201);
  // An invoice needs the business's address and phone.
  await db.admin`
    update identity.businesses
       set phone = '+15125550100', address_street = '100 Congress Ave', address_city = 'Austin',
           address_region = 'TX', address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const [plain] = await db.admin<{ id: string; name: string; duration_minutes: number }[]>`
    select id, name, duration_minutes from jobs.job_types
     where business_id = ${businessId} and fields = '[]'::jsonb order by sort limit 1`;
  return { businessId, type: plain as NonNullable<typeof plain> };
}

/** An owner (Olive) and two techs, Ann and Dan, who joined by invite. */
async function shop(world = makeWorld()) {
  const signedUp = await person(world);
  const made = await newBusiness(signedUp, "Lone Star Locks");
  const owner = await withNewToken(signedUp);
  const ann = await join(made.businessId, owner, await person(world), "Ann");
  const dan = await join(made.businessId, owner, await person(world), "Dan");
  return { ...made, owner, ann, dan, world };
}
type Shop = Awaited<ReturnType<typeof shop>>;

const jobBody = (s: Pick<Shop, "businessId" | "type">, more: object = {}) => ({
  id: randomUUID(),
  businessId: s.businessId,
  phone: nextPhone(),
  address: "1 Main St, Austin",
  jobTypeId: s.type.id,
  customFields: {},
  ...more,
});

const add = (who: Person, body: object) => call(who, "POST", "/v1/own-jobs", body);
const undo = (s: Pick<Shop, "businessId">, who: Person, jobId: string) =>
  call(who, "POST", `/v1/own-jobs/${jobId}/undo`, { businessId: s.businessId });

/** Ann adds a job; answers its id and phone. */
async function added(s: Shop, more: object = {}) {
  const body = jobBody(s, more);
  await ok(add(s.ann, body), 201);
  return { jobId: body.id, phone: body.phone, body };
}

/** The owner creates a job and gives it to someone. */
async function sentJob(s: Shop, tech: Person | null, more: object = {}) {
  const body = jobBody(s, { allowOpenJob: true, ...more });
  await ok(call(s.owner, "POST", "/v1/jobs", body), 201);
  if (tech) {
    const to = { businessId: s.businessId, techId: tech.userId, allowOverlap: true };
    await ok(call(s.owner, "POST", `/v1/jobs/${body.id}/assign`, to));
  }
  return { jobId: body.id, phone: body.phone };
}

async function arrive(s: Shop, who: Person, jobId: string) {
  for (const status of ["on_the_way", "arrived"]) {
    await ok(call(who, "POST", `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status }));
  }
}
const sendClose = (s: Shop, who: Person, jobId: string, more: object = {}) => {
  const body = {
    businessId: s.businessId,
    result: "done",
    amountCents: 20_000,
    parts: [],
    paymentMethod: "card",
    ...more,
  };
  return call(who, "POST", `/v1/jobs/${jobId}/close`, body, randomUUID());
};
async function close(s: Shop, who: Person, jobId: string, more: object = {}) {
  await arrive(s, who, jobId);
  return ok<{ job: Job; close: Record<string, unknown> }>(sendClose(s, who, jobId, more));
}

const handBack = (s: Shop, who: Person, jobId: string) =>
  ok(
    call(
      who,
      "POST",
      `/v1/jobs/${jobId}/hand-back`,
      { businessId: s.businessId, reason: "Flat tire" },
      randomUUID(),
    ),
    204,
  );
const giveTo = (s: Shop, jobId: string, tech: Person) =>
  ok(
    call(s.owner, "POST", `/v1/jobs/${jobId}/take-back`, {
      businessId: s.businessId,
      techId: tech.userId,
      allowOverlap: true,
    }),
  );
const work = (s: Shop, who: Person, jobId: string) =>
  call(who, "GET", `/v1/jobs/${jobId}/work?businessId=${s.businessId}`);
const search = async (who: Person, filters: object = {}) =>
  (await ok<{ items: JobListItem[] }>(call(who, "POST", "/v1/jobs/search", filters))).items;

const customerOf = async (s: Pick<Shop, "businessId">, phone: string) => {
  const [row] = await db.admin<
    { id: string; name: string; last_address: string; email: string; job_count: number }[]
  >`
    select id, name, last_address, email, job_count from customers.customers
     where business_id = ${s.businessId} and phone = ${phone} and deleted_at is null`;
  return row;
};
const countOf = async (table: "jobs.jobs" | "customers.customers", businessId: string) => {
  const [row] = await db.admin<{ n: number }[]>`
    select count(*)::int as n from ${db.admin(table)}
     where business_id = ${businessId} and deleted_at is null`;
  return row?.n;
};
const noticesOf = (jobId: string) =>
  db.admin<{ user_id: string }[]>`
    select user_id from messaging.notifications
     where job_id = ${jobId} and category = 'job_added'`;

/** The 20 seconds passed: the waiting notices are due, the queue and the pushes run. */
async function noticesDue(s: Shop) {
  await db.admin`
    update platform.queue set run_at = now()
     where business_id = ${s.businessId} and kind = 'messaging.job_added' and state = 'waiting'`;
  await s.world.app.queue.runDue();
  await s.world.app.outbox.deliverDue();
}

const SAVED = {
  customerName: "Saved Sally",
  customerEmail: "sally.saved@example.com",
  address: "99 Saved Rd, Austin",
};
const TYPED = { customerName: "Typed Tom", customerEmail: "tom.typed@example.com" };

/** A customer the business knows: a done job and a canceled one, with name, email and address. */
async function knownPhone(s: Shop, saved: object = SAVED) {
  const { jobId, phone } = await sentJob(s, s.dan, saved);
  await close(s, s.dan, jobId);
  const second = await sentJob(s, null, { ...saved, phone });
  const reason = { businessId: s.businessId, reason: "Called off" };
  await ok(call(s.owner, "POST", `/v1/jobs/${second.jobId}/cancel`, reason));
  expect((await customerOf(s, phone))?.job_count).toBe(2);
  return phone;
}

interface Side {
  jobId: string;
  phone: string;
  /** The answer with this side's own ids, phone, job number and times taken out. */
  same: (answer: unknown) => string;
}

/** Takes out what always differs between two jobs. A customer id is left in, so it shows. */
function sameBut(jobId: string, phone: string) {
  const times = ["createdAt", "updatedAt", "start", "sentAt", "validUntil", "closedAt", "at"];
  return (answer: unknown) =>
    JSON.stringify(answer, (key, value) =>
      key === "number" || (times.includes(key) && value !== null) ? `<${key}>` : value,
    )
      .replaceAll(jobId, "<job>")
      .replaceAll(phone, "<phone>");
}

/** The same typed input for a customer the business knows and for a new one. */
async function bothAdded(s: Shop, typed: object = TYPED) {
  const known = await knownPhone(s);
  const fresh = nextPhone();
  const answers: Response[] = [];
  const side = async (phone: string): Promise<Side> => {
    const body = jobBody(s, { ...typed, phone, notes: "Gate 42" });
    answers.push(await add(s.ann, body));
    return { jobId: body.id, phone, same: sameBut(body.id, phone) };
  };
  const sides = { known: await side(known), fresh: await side(fresh) };
  for (const answer of answers) await ok(answer.clone(), 201);
  return { ...sides, answers: answers as [Response, Response] };
}

/** Asks the same of both and expects the same status and body; gives the known one's body. */
async function bothAnswerTheSame<T = Record<string, unknown>>(
  sides: { known: Side; fresh: Side },
  ask: (side: Side) => Response | Promise<Response>,
  status = 200,
): Promise<T> {
  const known = await ok<T>(ask(sides.known), status);
  const fresh = await ok<T>(ask(sides.fresh), status);
  expect(sides.known.same(known)).toBe(sides.fresh.same(fresh));
  return known;
}

/** Nothing the business saved on the customer is in what the tech got. */
const expectNothingSaved = (answer: unknown) => {
  for (const secret of Object.values(SAVED)) expect(JSON.stringify(answer)).not.toContain(secret);
};

const LINES = [{ text: "Rekey cylinder", quantity: 1, unitCents: 9000 }];
const document = (s: Shop, who: Person, jobId: string, kind: "estimates" | "invoices") =>
  call(
    who,
    "POST",
    `/v1/jobs/${jobId}/${kind}`,
    { businessId: s.businessId, lines: LINES },
    randomUUID(),
  );
const sendDocument = (s: Shop, who: Person, id: string, kind: "estimates" | "invoices") =>
  call(who, "POST", `/v1/${kind}/${id}/send`, { businessId: s.businessId }, randomUUID());
/** Ann's draft of a job she holds; gives its id. */
async function draftOf(s: Shop, jobId: string, kind: "estimates" | "invoices") {
  const made = await ok<Record<string, { id: string }>>(document(s, s.ann, jobId, kind), 201);
  return (kind === "estimates" ? made.estimate?.id : made.invoice?.id) as string;
}

describe("adding a job", () => {
  it("Given a tech of B, when they add a job for B, then it is B's job, accepted, held by that tech, with the split the close would use for any of their jobs", async () => {
    const s = await shop();
    await db.admin`
      update identity.memberships set tech_percent = 45
       where business_id = ${s.businessId} and user_id = ${s.ann.userId}`;
    const body = jobBody(s, TYPED);

    const { job } = await ok<{ job: Record<string, unknown> }>(add(s.ann, body), 201);

    expect(job).toMatchObject({
      id: body.id,
      businessId: s.businessId,
      status: "accepted",
      techId: s.ann.userId,
      address: body.address,
    });
    const own = await close(s, s.ann, body.id);
    const sent = await sentJob(s, s.ann);
    const usual = await close(s, s.ann, sent.jobId);
    expect(own.close).toEqual({ ...usual.close, closedAt: own.close.closedAt });
    // 45% of $200, so the tech's own percent decided it.
    expect(JSON.stringify(own.close)).toContain("9000");
  });

  it("Given the save works, then the job's timeline has one event, accepted, by that tech", async () => {
    const s = await shop();

    const { jobId } = await added(s);

    const events = await db.admin`
      select from_status, to_status, user_id from jobs.job_events where job_id = ${jobId}`;
    expect([...events]).toEqual([
      { from_status: null, to_status: "accepted", user_id: s.ann.userId },
    ]);
  });

  it("Given the tech has a job at that time, then the new one saves with no warning", async () => {
    const s = await shop();
    const scheduledAt = new Date(Date.now() + 3 * 3_600_000).toISOString();
    await sentJob(s, s.ann, { scheduledAt });

    const answer = await ok(add(s.ann, jobBody(s, { scheduledAt })), 201);

    expect(Object.keys(answer)).toEqual(["job"]);
    expect(JSON.stringify(answer)).not.toMatch(/busy|overlap/i);
  });

  it("Given a wrong custom field, a job type of another business or a start more than 5 minutes ago, then 400 `validation_failed` with createJob's paths, and nothing is saved", async () => {
    const s = await shop();
    const other = await shop(s.world);
    const wrong = [
      jobBody(s, { customFields: { no_such_field: "x" } }),
      jobBody(s, { jobTypeId: other.type.id }),
      jobBody(s, { scheduledAt: new Date(Date.now() - 6 * 60_000).toISOString() }),
    ];

    for (const body of wrong) {
      const mine = await refused(add(s.ann, body), 400, "validation_failed");
      const theirs = await refused(call(s.owner, "POST", "/v1/jobs", body), 400, mine.code);

      expect(mine.details?.length).toBeGreaterThan(0);
      expect(mine.details).toEqual(theirs.details);
    }
    expect(await countOf("jobs.jobs", s.businessId)).toBe(0);
    expect(await countOf("customers.customers", s.businessId)).toBe(0);
  });

  it("Given a picked suggestion, then the job has its place, with at most one paid lookup; given the lookup fails, then the job saves with no place", async () => {
    const s = await shop();
    const pick = {
      businessId: s.businessId,
      placeId: BROOKLYN,
      sessionToken: "0193b6a0-7c00-7000-8000-0000000000aa",
    };
    const placeOf = async (jobId: string) =>
      (await db.admin`select city, postal_code from jobs.job_places where job_id = ${jobId}`)[0];

    await ok(call(s.ann, "POST", "/v1/addresses/resolve", pick));
    const { jobId } = await added(s, { placeId: BROOKLYN });
    const paidWithPlace = [...s.world.paid];
    s.world.state.mapsDown = true;
    const without = await added(s, { placeId: "fake-9-oak-ave" });

    expect(paidWithPlace).toEqual([BROOKLYN]);
    expect(await placeOf(jobId)).toEqual({ city: "Brooklyn", postal_code: "11215" });
    expect(await placeOf(without.jobId)).toBeUndefined();
  });

  it("Given a tech, when they ask for address suggestions, then it works on the live check of `job.add_own`; turned off since, 403", async () => {
    const s = await shop();
    const ask = () =>
      call(s.ann, "POST", "/v1/addresses/suggest", {
        businessId: s.businessId,
        text: "412 7th",
        sessionToken: "0193b6a0-7c00-7000-8000-0000000000aa",
      });

    const found = await ok<{ suggestions: unknown[] }>(ask());
    const who = { businessId: s.businessId, userId: s.ann.userId };
    await ok(call(s.owner, "POST", "/v1/members/disable", who));

    expect(found.suggestions.length).toBeGreaterThan(0);
    await refused(ask(), 403, "permission_denied");
  });

  it("Given this tech holds an open job for that phone, then 409 `open_job_exists` names that job; with `allowOpenJob` it saves", async () => {
    const s = await shop();
    const { phone } = await sentJob(s, s.dan);
    const mine = await sentJob(s, s.ann, { phone });
    const body = jobBody(s, { phone });

    const error = await refused(add(s.ann, body), 409, "open_job_exists");
    const saved = await add(s.ann, { ...body, allowOpenJob: true });

    // Only the caller's own: Dan's open job for the same phone is never told.
    expect(error.details).toEqual([{ path: "openJobIds", message: mine.jobId }]);
    await ok(saved, 201);
  });

  it("Given `leadSource`, `urgent` or `durationMinutes` is sent, then it is not used: not urgent, the type's length", async () => {
    const s = await shop();
    const extras = { leadSource: "yelp", urgent: true, durationMinutes: 777 };

    const { jobId } = await added(s, extras);

    const [saved] = await db.admin`
      select lead_source, urgent, duration_minutes from jobs.jobs where id = ${jobId}`;
    expect(saved).toEqual({
      lead_source: null,
      urgent: false,
      duration_minutes: s.type.duration_minutes,
    });
  });
});

describe("sent again", () => {
  it("Given the same id is sent twice, also at the same time, then there is one job, one customer count and one notice, and both answers are the same", async () => {
    const s = await shop();
    const body = jobBody(s, TYPED);

    const twice = await Promise.all([add(s.ann, body), add(s.ann, body)]);
    const later = await add(s.ann, body);

    const answers = [];
    for (const response of [...twice, later]) answers.push(await ok(response, 201));
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    expect(await countOf("jobs.jobs", s.businessId)).toBe(1);
    expect((await customerOf(s, body.phone))?.job_count).toBe(1);
    await noticesDue(s);
    expect((await noticesOf(body.id)).map((n) => n.user_id)).toEqual([s.owner.userId]);
  });

  it("Given the job was closed since, when the same id is sent again, then address, notes and custom fields are empty", async () => {
    const s = await shop();
    const { jobId, body } = await added(s, { ...TYPED, notes: "Gate 42" });
    await close(s, s.ann, jobId);

    const { job } = await ok<{ job: Record<string, unknown> }>(add(s.ann, body), 201);

    expect(job).toMatchObject({
      id: jobId,
      status: "done",
      address: "",
      notes: null,
      customFields: {},
    });
  });

  it("Given the job was undone, given back or given to another tech, when the same id is sent again, then 409 `job_id_taken`, no job is made and nothing says who has it", async () => {
    const s = await shop();
    const undone = await added(s);
    await ok(undo(s, s.ann, undone.jobId));
    const givenBack = await added(s);
    await handBack(s, s.ann, givenBack.jobId);
    const moved = await added(s);
    await giveTo(s, moved.jobId, s.dan);
    const before = await countOf("jobs.jobs", s.businessId);

    for (const { body } of [undone, givenBack, moved]) {
      const error = await refused(add(s.ann, body), 409, "job_id_taken");

      expect(error.details ?? []).toEqual([]);
      expect(JSON.stringify(error)).not.toContain(s.dan.userId);
      expect(JSON.stringify(error)).not.toMatch(/Dan\b/);
    }
    expect(await countOf("jobs.jobs", s.businessId)).toBe(before);
  });

  it("Given the id of a job of someone else or of another business, then 409 `job_id_taken`", async () => {
    const s = await shop();
    const other = await shop(s.world);
    const dans = await sentJob(s, s.dan);
    // Ann holds it, but the owner sent it: not one she added.
    const sentToAnn = await sentJob(s, s.ann);
    const elsewhere = await sentJob(other, null);

    for (const { jobId } of [dans, sentToAnn, elsewhere]) {
      await refused(add(s.ann, jobBody(s, { id: jobId })), 409, "job_id_taken");
    }
  });
});

describe("the owner's customer", () => {
  it("Given a new phone, then B has a new customer with the typed name, address and email", async () => {
    const s = await shop();

    const { phone, body } = await added(s, TYPED);

    expect(await customerOf(s, phone)).toMatchObject({
      name: TYPED.customerName,
      last_address: body.address,
      email: TYPED.customerEmail,
      job_count: 1,
    });
  });

  it("Given the phone is B's customer with a name, address and email, then the job joins them, all three stay, and the job keeps the typed address", async () => {
    const s = await shop();
    const phone = await knownPhone(s);
    const before = await customerOf(s, phone);

    const { jobId, body } = await added(s, { ...TYPED, phone });

    expect(await customerOf(s, phone)).toEqual({ ...before, job_count: 3 });
    const [job] = await db.admin`select customer_id, address from jobs.jobs where id = ${jobId}`;
    expect(job).toEqual({ customer_id: before?.id, address: body.address });
  });

  it("Given that customer has no name or no email, then the typed one fills it", async () => {
    const s = await shop();
    const noName = await knownPhone(s, { ...SAVED, customerName: undefined });
    const noEmail = await knownPhone(s, { ...SAVED, customerEmail: undefined });

    await added(s, { ...TYPED, phone: noName });
    await added(s, { ...TYPED, phone: noEmail });

    expect(await customerOf(s, noName)).toMatchObject({
      name: TYPED.customerName,
      email: SAVED.customerEmail,
    });
    expect(await customerOf(s, noEmail)).toMatchObject({
      name: SAVED.customerName,
      email: TYPED.customerEmail,
    });
  });

  it("Given a tech closes a job they added with a customer email, then it is saved only when the customer has none; the same on a job the owner sent (B496)", async () => {
    const s = await shop();
    const atClose = { customerEmail: "at.close@example.com" };
    const phone = await knownPhone(s);
    const known = await added(s, { phone });
    const fresh = await added(s);
    const sent = await sentJob(s, s.ann, SAVED);

    const answers = [];
    for (const { jobId } of [known, fresh]) {
      const answer = await close(s, s.ann, jobId, atClose);
      answers.push(sameBut(jobId, "")({ ...answer.job, close: answer.close }));
    }
    await close(s, s.ann, sent.jobId, atClose);

    expect((await customerOf(s, phone))?.email).toBe(SAVED.customerEmail);
    expect((await customerOf(s, fresh.phone))?.email).toBe(atClose.customerEmail);
    expect((await customerOf(s, sent.phone))?.email).toBe(SAVED.customerEmail);
    // And the close says nothing about which it was.
    expect(answers[0]).toBe(answers[1]);
  });
});

describe("nothing tells the tech the customer was known", () => {
  it("Given both, then status, fields and values of the add answer are the same but for ids, job number and times, and no answer has a customer id or customer", async () => {
    const s = await shop();

    const both = await bothAdded(s);

    const [known, fresh] = both.answers;
    const answers = [await known.json(), await fresh.json()];
    expect(both.known.same(answers[0])).toBe(both.fresh.same(answers[1]));
    expect([...known.headers.keys()].sort()).toEqual([...fresh.headers.keys()].sort());
    const customers = [
      await customerOf(s, both.known.phone),
      await customerOf(s, both.fresh.phone),
    ];
    for (const answer of answers) {
      expect(JSON.stringify(answer)).not.toMatch(/customer/i);
      for (const customer of customers) {
        expect(JSON.stringify(answer)).not.toContain(customer?.id);
      }
      expectNothingSaved(answer);
    }
  });

  it("Given both, when the tech opens the job's work view, then it has the typed name, phone and email", async () => {
    const s = await shop();
    const both = await bothAdded(s);

    const view = await bothAnswerTheSame<JobWork>(both, ({ jobId }) => work(s, s.ann, jobId));

    expect(view.customer).toEqual({
      name: TYPED.customerName,
      phone: both.known.phone,
      email: TYPED.customerEmail,
    });
    expectNothingSaved(view);
  });

  it("Given both, when the tech opens the job's work view, then what they did not type is null", async () => {
    const s = await shop();
    const both = await bothAdded(s, {});

    const view = await bothAnswerTheSame<JobWork>(both, ({ jobId }) => work(s, s.ann, jobId));

    expect(view.customer).toEqual({ name: null, phone: both.known.phone, email: null });
    expectNothingSaved(view);
  });

  it("Given both, when the tech lists jobs, then the row has the typed name", async () => {
    const s = await shop();
    const both = await bothAdded(s);

    const rows = await search(s.ann);

    const row = ({ jobId }: Side) => rows.find((item) => item.id === jobId);
    expect(rows).toHaveLength(2);
    expect(row(both.known)?.customerName).toBe(TYPED.customerName);
    expect(both.known.same(row(both.known))).toBe(both.fresh.same(row(both.fresh)));
    expectNothingSaved(rows);
  });

  it("Given both, when the tech lists jobs with no name typed, then the row's name is null for both", async () => {
    const s = await shop();
    await bothAdded(s, {});

    const rows = await search(s.ann);

    expect(rows.map((item) => item.customerName)).toEqual([null, null]);
  });

  it("Given both, when the tech searches the saved name, then the job is not found; by the typed name it is", async () => {
    const s = await shop();
    const both = await bothAdded(s);
    const ids = [both.known.jobId, both.fresh.jobId].sort();
    const found = async (who: Person, term: string) =>
      (await search(who, { q: term })).map((item) => item.id).sort();

    expect(await found(s.ann, "Saved Sally")).toEqual([]);
    expect(await found(s.ann, "Typed Tom")).toEqual(ids);
    // The phone, address and notes they typed find both too.
    expect(await found(s.ann, both.known.phone)).toEqual([both.known.jobId]);
    expect(await found(s.ann, both.fresh.phone)).toEqual([both.fresh.jobId]);
    expect(await found(s.ann, "Gate 42")).toEqual(ids);
    expect(await found(s.ann, "99 Saved Rd")).toEqual([]);
  });

  it("Given both, when the tech reads the job by work view, list, move or close, then `customerId` is the empty UUID, and a search with the real `customerId` finds no job they added", async () => {
    const s = await shop();
    const both = await bothAdded(s);
    const move = (status: string) => (side: Side) =>
      call(s.ann, "POST", `/v1/jobs/${side.jobId}/status`, { businessId: s.businessId, status });
    const done = {
      businessId: s.businessId,
      result: "done",
      amountCents: 20_000,
      parts: [],
      paymentMethod: "card",
    };

    const view = await bothAnswerTheSame<JobWork>(both, ({ jobId }) => work(s, s.ann, jobId));
    const listed = (await search(s.ann)).map((item) => item.customerId);
    const onTheWay = await bothAnswerTheSame<{ job: Job }>(both, move("on_the_way"));
    const arrived = await bothAnswerTheSame<{ job: Job }>(both, move("arrived"));
    const closed = await bothAnswerTheSame<{ job: Job }>(both, ({ jobId }) =>
      call(s.ann, "POST", `/v1/jobs/${jobId}/close`, done, randomUUID()),
    );
    const listedClosed = (await search(s.ann)).map((item) => item.customerId);

    expect([
      view.job.customerId,
      onTheWay.job.customerId,
      arrived.job.customerId,
      closed.job.customerId,
    ]).toEqual([EMPTY_ID, EMPTY_ID, EMPTY_ID, EMPTY_ID]);
    expect([...listed, ...listedClosed]).toEqual([EMPTY_ID, EMPTY_ID, EMPTY_ID, EMPTY_ID]);
    for (const { phone } of [both.known, both.fresh]) {
      const customerId = (await customerOf(s, phone))?.id;
      expect(await search(s.ann, { customerId })).toEqual([]);
    }
    expect(await search(s.ann, { customerId: EMPTY_ID })).toEqual([]);
  });

  it("Given no typed email, when the tech sends the job's estimate or invoice, then both answer `no_customer_email`", async () => {
    const s = await shop();
    const both = await bothAdded(s, { customerName: TYPED.customerName });

    for (const kind of ["estimates", "invoices"] as const) {
      for (const { jobId } of [both.known, both.fresh]) {
        const id = await draftOf(s, jobId, kind);

        await refused(sendDocument(s, s.ann, id, kind), 422, "no_customer_email");
      }
    }
  });

  it("Given a typed email, when they send it, then both send; the known one goes to B's saved email", async () => {
    const s = await shop();
    const both = await bothAdded(s);

    for (const kind of ["estimates", "invoices"] as const) {
      const ids = {
        [both.known.jobId]: await draftOf(s, both.known.jobId, kind),
        [both.fresh.jobId]: await draftOf(s, both.fresh.jobId, kind),
      };
      const answers = [];
      for (const side of [both.known, both.fresh]) {
        const id = ids[side.jobId] as string;
        const answer = await ok(sendDocument(s, s.ann, id, kind));
        expectNothingSaved(answer);
        answers.push(side.same(answer).replaceAll(id, "<document>"));
      }
      expect(answers[0]).toBe(answers[1]);
    }
    await s.world.app.queue.runDue();
    await s.world.app.outbox.deliverDue();

    const invoiced = s.world.email.sent.filter((mail) => mail.subject.startsWith("Invoice"));
    expect(invoiced.map((mail) => mail.to).sort()).toEqual(
      [SAVED.customerEmail, TYPED.customerEmail].sort(),
    );
  });

  it("Given two adds for one phone and the first undone, when the tech sends the second's invoice, then both answer the same and send", async () => {
    const s = await shop();
    const both = await bothAdded(s);
    const answers: string[] = [];
    for (const side of [both.known, both.fresh]) {
      const body = jobBody(s, { ...TYPED, phone: side.phone, allowOpenJob: true });
      await ok(add(s.ann, body), 201);
      await ok(undo(s, s.ann, side.jobId));

      const invoiceId = await draftOf(s, body.id, "invoices");
      const answer = await ok(sendDocument(s, s.ann, invoiceId, "invoices"));
      expectNothingSaved(answer);
      answers.push(sameBut(body.id, side.phone)(answer).replaceAll(invoiceId, "<document>"));
    }

    expect(answers[0]).toBe(answers[1]);
    // Two items: each run claims what is due now.
    await s.world.app.queue.runDue();
    await s.world.app.queue.runDue();
    const invoiced = s.world.email.sent.filter((mail) => mail.subject.startsWith("Invoice"));
    expect(invoiced.map((mail) => mail.to).sort()).toEqual(
      [SAVED.customerEmail, TYPED.customerEmail].sort(),
    );
  });

  it("Given an open job, when the tech reads its invoice, then `billTo` has the typed name; its PDF link refuses them", async () => {
    const s = await shop();
    const both = await bothAdded(s);
    const invoice: Record<string, string> = {};
    for (const { jobId } of [both.known, both.fresh]) {
      invoice[jobId] = await draftOf(s, jobId, "invoices");
    }
    type Read = { invoice: { billTo: unknown } };
    const read = (side: Side) =>
      call(s.ann, "GET", `/v1/jobs/${side.jobId}/invoice?businessId=${s.businessId}`);
    const link = (who: Person, id?: string) =>
      call(who, "GET", `/v1/invoices/${id}/pdf?businessId=${s.businessId}`);

    const seen: unknown[] = [];
    for (const side of [both.known, both.fresh]) {
      seen.push((await ok<Read>(read(side))).invoice.billTo);
      await ok(sendDocument(s, s.ann, invoice[side.jobId] as string, "invoices"));
      seen.push((await ok<Read>(read(side))).invoice.billTo);
    }
    // Two items: each run claims what is due now.
    await s.world.app.queue.runDue();
    await s.world.app.queue.runDue();

    const typed = { name: TYPED.customerName, address: "1 Main St, Austin" };
    expect(seen).toEqual([typed, typed, typed, typed]);
    for (const { jobId } of [both.known, both.fresh]) {
      await ok(link(s.owner, invoice[jobId]));
      await refused(link(s.ann, invoice[jobId]), 404, "not_found");
    }
  });

  it("Given the tech gave the job back and accepts it again, then the answer has the typed name", async () => {
    const s = await shop();
    const both = await bothAdded(s);
    for (const { jobId } of [both.known, both.fresh]) {
      await handBack(s, s.ann, jobId);
      const to = { businessId: s.businessId, techIds: [s.ann.userId] };
      await ok(call(s.owner, "POST", `/v1/jobs/${jobId}/offers`, to), 201);
    }

    const answer = await bothAnswerTheSame<{ job: Job; customer: { name: string } }>(
      both,
      ({ jobId }) => call(s.ann, "POST", `/v1/jobs/${jobId}/accept`, { businessId: s.businessId }),
    );

    expect(answer.customer.name).toBe(TYPED.customerName);
    expect(answer.job.customerId).toBe(EMPTY_ID);
    expectNothingSaved(answer);
  });

  it("Given another tech holds an open job for that phone, then the add works and nothing in the answer says so", async () => {
    const s = await shop();
    const { phone, jobId: dansJob } = await sentJob(s, s.dan, SAVED);
    const taken = jobBody(s, { ...TYPED, phone });
    const free = jobBody(s, TYPED);

    const [withOpenJob, without] = [
      await ok(add(s.ann, taken), 201),
      await ok(add(s.ann, free), 201),
    ];

    expect(sameBut(taken.id, phone)(withOpenJob)).toBe(sameBut(free.id, free.phone)(without));
    expect(JSON.stringify(withOpenJob)).not.toContain(dansJob);
    expect(JSON.stringify(withOpenJob)).not.toMatch(/open/i);
  });

  it("Given both were undone, then the answers are the same, and adding the phone again answers the same", async () => {
    const s = await shop();
    const both = await bothAdded(s);

    await bothAnswerTheSame(both, ({ jobId }) => undo(s, s.ann, jobId));
    const again: string[] = [];
    for (const { phone } of [both.known, both.fresh]) {
      const body = jobBody(s, { ...TYPED, phone });
      again.push(sameBut(body.id, phone)(await ok(add(s.ann, body), 201)));
    }

    expect(again[0]).toBe(again[1]);
  });

  it("Given another tech is given the job, then they read the saved contact, as on any job", async () => {
    const s = await shop();
    const { known } = await bothAdded(s);
    await giveTo(s, known.jobId, s.dan);

    const view = await ok<JobWork>(work(s, s.dan, known.jobId));

    expect(view.customer).toMatchObject({ name: SAVED.customerName, phone: known.phone });
    expect(view.job.customerId).toBe((await customerOf(s, known.phone))?.id);
  });

  it("Given the owner, then every read shows the saved customer and the real `customerId`", async () => {
    const s = await shop();
    const { known } = await bothAdded(s);
    const customerId = (await customerOf(s, known.phone))?.id;

    const detail = await ok(
      call(s.owner, "GET", `/v1/jobs/${known.jobId}?businessId=${s.businessId}`),
    );
    const byCustomer = await search(s.owner, { businessId: s.businessId, customerId });
    const bySavedName = await search(s.owner, { q: "Saved Sally" });

    expect(JSON.stringify(detail)).toContain(SAVED.customerName);
    expect(JSON.stringify(detail)).toContain(customerId);
    expect(JSON.stringify(detail)).not.toContain(TYPED.customerName);
    const row = byCustomer.find((item) => item.id === known.jobId);
    expect(row).toMatchObject({ customerId, customerName: SAVED.customerName });
    expect(bySavedName.map((item) => item.id)).toContain(known.jobId);
  });
});

// Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B601). The phone's words are in
// apps/mobile tech-job/job-details.test.ts.
describe("the tech's own note", () => {
  const NOTE = { notes: "Gate 42" };
  const isOwnNote = async (s: Shop, who: Person, jobId: string) =>
    (await ok<JobWork>(work(s, who, jobId))).isOwnNote;
  const edit = (s: Shop, jobId: string, change: object) =>
    ok(call(s.owner, "PATCH", `/v1/jobs/${jobId}`, { businessId: s.businessId, ...change }));

  it("Given a tech added a job with a note, when they read it, then `isOwnNote` is true", async () => {
    const s = await shop();
    const { jobId } = await added(s, NOTE);

    const view = await ok<JobWork>(work(s, s.ann, jobId));

    expect(view.job.notes).toBe(NOTE.notes);
    expect(view.isOwnNote).toBe(true);
  });

  it("Given the owner changed the note since, then `isOwnNote` is false", async () => {
    const s = await shop();
    const { jobId } = await added(s, NOTE);
    await edit(s, jobId, { notes: "Gate 43" });

    expect(await isOwnNote(s, s.ann, jobId)).toBe(false);
  });

  it("Given the owner changed only the time or the price, then `isOwnNote` is still true", async () => {
    const s = await shop();
    const { jobId } = await added(s, NOTE);
    const scheduledAt = new Date(Date.now() + 5 * 3_600_000).toISOString();
    await edit(s, jobId, { scheduledAt });
    await edit(s, jobId, { quotedPriceCents: 9000 });

    expect(await isOwnNote(s, s.ann, jobId)).toBe(true);
  });

  it("Given a job the office made, then `isOwnNote` is false", async () => {
    const s = await shop();
    const { jobId } = await sentJob(s, s.ann, NOTE);

    expect(await isOwnNote(s, s.ann, jobId)).toBe(false);
  });

  it("Given a job Ann added that another tech holds now, when that tech reads it, then `isOwnNote` is false", async () => {
    const s = await shop();
    const { jobId } = await added(s, NOTE);
    await giveTo(s, jobId, s.dan);

    expect(await isOwnNote(s, s.dan, jobId)).toBe(false);
  });

  it("Given Ann gave the job back and took it again, then `isOwnNote` is true", async () => {
    const s = await shop();
    const { jobId } = await added(s, NOTE);
    const { businessId } = s;
    await handBack(s, s.ann, jobId);
    const to = { businessId, techIds: [s.ann.userId] };
    await ok(call(s.owner, "POST", `/v1/jobs/${jobId}/offers`, to), 201);
    await ok(call(s.ann, "POST", `/v1/jobs/${jobId}/accept`, { businessId }));

    expect(await isOwnNote(s, s.ann, jobId)).toBe(true);
  });

  it("Given a closed job, or one the tech doesn't hold, then `getJobWork` answers 404 as before", async () => {
    const s = await shop();
    const { jobId } = await added(s, NOTE);
    const whileOpen = await isOwnNote(s, s.ann, jobId);

    const notHeld = work(s, s.dan, jobId);
    await refused(notHeld, 404, "not_found");
    await close(s, s.ann, jobId);
    await refused(work(s, s.ann, jobId), 404, "not_found");

    expect(whileOpen).toBe(true);
  });

  // Holds today too: a guard.
  it("Given a tech, when they ask for an added job's detail, then 403; its owner in business A asking for business B gets 404", async () => {
    const s = await shop();
    const other = await shop(s.world);
    const { jobId } = await added(s);
    const detail = (who: Person, businessId: string) =>
      call(who, "GET", `/v1/jobs/${jobId}?businessId=${businessId}`);

    await refused(detail(s.ann, s.businessId), 403, "permission_denied");
    await refused(detail(s.owner, other.businessId), 404, "not_found");
  });
});

describe("the owner's notice", () => {
  it("Given a job was added 20 seconds ago, then each person with `job.view_all` gets one `job_added` notice with the tech's name, job type and start; the adder gets none", async () => {
    const s = await shop();
    const scheduledAt = new Date(Date.now() + 3_600_000).toISOString();
    const { jobId } = await added(s, { scheduledAt });

    await noticesDue(s);

    const page = await ok<{ items: ListedNotification[] }>(
      call(s.owner, "GET", "/v1/notifications"),
    );
    const mine = page.items.filter((n) => n.category === "job_added");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      jobId,
      jobTitle: s.type.name,
      addedJob: { techName: "Ann", startsAt: scheduledAt, customerHasOpenJob: false },
    });
    expect((await noticesOf(jobId)).map((n) => n.user_id)).toEqual([s.owner.userId]);
  });

  it("Given less than 20 seconds, then there is no notice yet", async () => {
    const s = await shop();
    const { jobId } = await added(s);

    await s.world.app.queue.runDue();

    expect(await noticesOf(jobId)).toHaveLength(0);
    const waiting = await db.admin`
      select payload from platform.queue
       where business_id = ${s.businessId} and kind = 'messaging.job_added' and state = 'waiting'`;
    expect([...waiting]).toEqual([{ payload: { jobId } }]);
  });

  it("Given the notice, its push and its queue item, then none has the customer's name, phone, address, email or notes", async () => {
    const s = await shop();
    const { jobId, phone } = await added(s, { ...TYPED, notes: "Gate 42" });
    const items = await db.admin`
      select to_jsonb(q) as item from platform.queue q
       where business_id = ${s.businessId} and kind = 'messaging.job_added'`;

    await noticesDue(s);

    const rows = await db.admin`
      select to_jsonb(n) as row from messaging.notifications n where job_id = ${jobId}`;
    const pushes = s.world.push.sent.filter((m) => m.jobId === jobId);
    const page = await ok(call(s.owner, "GET", "/v1/notifications"));
    expect([items.length, rows.length]).toEqual([1, 1]);
    expect(pushes.map((m) => [m.userId, m.category, m.text])).toEqual([
      [s.owner.userId, "job_added", { title: "Ann added a job", body: "House lockout" }],
    ]);
    const all = JSON.stringify([items, rows, pushes, page]);
    for (const secret of [TYPED.customerName, phone, "1 Main St", TYPED.customerEmail, "Gate 42"]) {
      expect(all).not.toContain(secret);
    }
  });
});

describe("undo", () => {
  it("Given Undo within 10 seconds, then the job is gone and B's owner never gets a notice", async () => {
    const s = await shop();
    const { jobId, phone } = await added(s, TYPED);

    const answer = await ok(undo(s, s.ann, jobId));
    await noticesDue(s);

    expect(answer).toEqual({ jobId });
    await refused(work(s, s.ann, jobId), 404, "not_found");
    await refused(
      call(s.owner, "GET", `/v1/jobs/${jobId}?businessId=${s.businessId}`),
      404,
      "not_found",
    );
    expect(await search(s.owner)).toEqual([]);
    expect(await customerOf(s, phone)).toBeUndefined();
    expect(await noticesOf(jobId)).toHaveLength(0);
    expect(s.world.push.sent.filter((m) => m.jobId === jobId)).toEqual([]);
  });

  it("Given the same undo again, then 200 and nothing changes", async () => {
    const s = await shop();
    const phone = await knownPhone(s);
    const { jobId } = await added(s, { ...TYPED, phone });
    const first = await ok(undo(s, s.ann, jobId));
    const before = await customerOf(s, phone);

    const again = await ok(undo(s, s.ann, jobId));

    expect(again).toEqual(first);
    expect(await customerOf(s, phone)).toEqual(before);
    expect(before?.job_count).toBe(2);
  });

  it("Given the tech is on the way, or gave the job back, or the owner gave it to someone else, then 409 `undo_too_late`", async () => {
    const s = await shop();
    const moving = await added(s);
    const status = { businessId: s.businessId, status: "on_the_way" };
    await ok(call(s.ann, "POST", `/v1/jobs/${moving.jobId}/status`, status));
    const givenBack = await added(s);
    await handBack(s, s.ann, givenBack.jobId);
    const moved = await added(s);
    await giveTo(s, moved.jobId, s.dan);

    for (const { jobId } of [moving, givenBack, moved]) {
      await refused(undo(s, s.ann, jobId), 409, "undo_too_late");
    }

    expect(await countOf("jobs.jobs", s.businessId)).toBe(3);
  });

  it("Given an undo and the owner giving the job away at the same moment, then exactly one of them wins", async () => {
    const s = await shop();
    const { jobId } = await added(s);

    const [undone, given] = await Promise.all([
      undo(s, s.ann, jobId),
      call(s.owner, "POST", `/v1/jobs/${jobId}/take-back`, {
        businessId: s.businessId,
        techId: s.dan.userId,
        allowOverlap: true,
      }),
    ]);

    const both = [undone.status, given.status];
    expect([
      [200, 404],
      [409, 200],
    ]).toContainEqual(both);
    expect(await countOf("jobs.jobs", s.businessId)).toBe(undone.status === 200 ? 0 : 1);
  });

  /** Lines the calls up at the customer's row, so they run at once and in this order. */
  const atCustomer = async (phone: string, calls: (() => Response | Promise<Response>)[]) => {
    const answers = await inOrderAtRow(
      db.admin,
      (tx) => tx`select 1 from customers.customers where phone = ${phone} for update`,
      calls,
    );
    await expectNoCrash(answers);
    return answers.map((answer) => answer.status);
  };

  it.each([
    { who: "the owner", path: "/v1/jobs" },
    { who: "another tech", path: "/v1/own-jobs" },
  ])(
    "Given an undo while $who saves a job for the same new phone, then the customer stays with what they typed",
    async ({ path }) => {
      const s = await shop();
      const { jobId, phone } = await added(s, { customerName: "Typed Tom" });
      const typed = { customerName: "Typed Tom", address: "2 Side St, Austin" };
      const body = jobBody(s, { ...typed, phone, allowOpenJob: true });
      const saver = path === "/v1/jobs" ? s.owner : s.dan;

      const statuses = await atCustomer(phone, [
        () => call(saver, "POST", path, body),
        () => undo(s, s.ann, jobId),
      ]);

      expect(statuses).toEqual([201, 200]);
      expect(await customerOf(s, phone)).toMatchObject({
        name: typed.customerName,
        last_address: typed.address,
        job_count: 1,
      });
    },
  );

  it("Given two adds for one new phone, when both are undone at the same moment, then the customer is gone", async () => {
    const s = await shop();
    const first = await added(s, TYPED);
    const second = await added(s, { ...TYPED, phone: first.phone, allowOpenJob: true });

    const statuses = await atCustomer(first.phone, [
      () => undo(s, s.ann, first.jobId),
      () => undo(s, s.ann, second.jobId),
    ]);

    expect(statuses).toEqual([200, 200]);
    expect(await customerOf(s, first.phone)).toBeUndefined();
  });

  it("Given an undo while the tech closes another added job for that phone with an email, then both work and the email stays", async () => {
    const s = await shop();
    const first = await added(s, TYPED);
    const second = await added(s, { customerName: "Tim", phone: first.phone, allowOpenJob: true });
    await arrive(s, s.ann, second.jobId);

    const statuses = await atCustomer(first.phone, [
      () => undo(s, s.ann, first.jobId),
      () => sendClose(s, s.ann, second.jobId, { customerEmail: "late@example.com" }),
    ]);

    expect(statuses).toEqual([200, 200]);
    expect(await customerOf(s, first.phone)).toMatchObject({
      name: "Tim",
      email: "late@example.com",
    });
  });

  it("Given `UNDO_ADD_TAKEN_SECONDS`, then the undo's limit and the notice's delay in SQL are the same number", async () => {
    const [sql] = await db.admin<{ undo: string; notice: string }[]>`
      select pg_get_functiondef('jobs.undo_own_job'::regproc) as undo,
             pg_get_functiondef('messaging.plan_job_added'::regproc) as notice`;
    const seconds = (text = "") =>
      [...text.matchAll(/interval '(\d+) seconds'/g)].map((m) => Number(m[1]));

    expect(seconds(sql?.undo)).toEqual([UNDO_ADD_TAKEN_SECONDS]);
    expect(seconds(sql?.notice)).toEqual([UNDO_ADD_TAKEN_SECONDS]);
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B514)
describe("undo and the job's lock", () => {
  it("Given a job the caller did not add, locked by another transaction, when they undo it, then 404 `not_found` at once, without waiting for the lock", async () => {
    const s = await shop();
    const anns = await added(s);
    const sent = await sentJob(s, s.dan);

    for (const { jobId } of [anns, sent]) {
      // The answer comes while the lock is still held: one that waits runs into lock_timeout.
      const answer = await db.admin.begin(async (tx) => {
        await tx`select 1 from jobs.jobs where id = ${jobId} for update`;
        return undo(s, s.dan, jobId);
      });

      await refused(answer, 404, "not_found");
    }
  });

  it("Given two undos of one job at the same moment, when both finish, then both answer 200 and the job is removed once", async () => {
    const s = await shop();
    const phone = await knownPhone(s);
    const { jobId } = await added(s, { ...TYPED, phone });

    const answers = await inOrderAtJobRow(db.admin, jobId, [
      () => undo(s, s.ann, jobId),
      () => undo(s, s.ann, jobId),
    ]);

    for (const answer of answers) expect(await ok(answer)).toEqual({ jobId });
    // Removed twice, the customer's count would drop to 1.
    expect(await customerOf(s, phone)).toMatchObject({ job_count: 2 });
    const [removed] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from audit.log
       where row_id = ${jobId} and action = 'jobs.jobs.update' and after ->> 'address' = 'changed'`;
    expect(removed?.n).toBe(1);
  });

  it("Given an undo waits while the owner gives the job away, when it goes on, then 409 `undo_too_late`", async () => {
    const s = await shop();
    const { jobId } = await added(s);
    const toDan = { businessId: s.businessId, techId: s.dan.userId, allowOverlap: true };

    const [given, undone] = await inOrderAtJobRow(db.admin, jobId, [
      () => call(s.owner, "POST", `/v1/jobs/${jobId}/take-back`, toDan),
      () => undo(s, s.ann, jobId),
    ]);

    await ok(given as Response);
    await refused(undone as Response, 409, "undo_too_late");
    expect(await countOf("jobs.jobs", s.businessId)).toBe(1);
  });

  it("Given a caller from business B, when they undo a job of A, then 404 `not_found`", async () => {
    const a = await shop();
    const b = await shop(a.world);
    const { jobId } = await added(a);

    await refused(undo(a, b.ann, jobId), 404, "not_found");
    await refused(undo(b, b.ann, jobId), 404, "not_found");

    expect(await countOf("jobs.jobs", a.businessId)).toBe(1);
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B524)
describe("control characters in a job's text", () => {
  it("Given a NUL or half a surrogate pair in name, address, notes or a custom field, when the route is called, then 400 `validation_failed` and nothing is saved (all three routes, real database)", async () => {
    const s = await shop();
    const [car] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types
       where business_id = ${s.businessId} and key = 'car_lockout' and deleted_at is null`;
    const honda = { vehicle_make: "Honda", vehicle_model: "Civic" };
    const base = { jobTypeId: car?.id, customFields: honda };
    const saved = await sentJob(s, null, { ...base, ...SAVED, notes: "Gate 42" });
    const stateOf = async () => ({
      jobs: await db.admin`
        select id, address, notes, custom_fields from jobs.jobs where business_id = ${s.businessId}`,
      customers: await db.admin`
        select phone, name, last_address from customers.customers
         where business_id = ${s.businessId}`,
    });
    const before = await stateOf();
    const bad: [string, object][] = [
      ["customerName", { customerName: "Car\u0000la" }],
      ["address", { address: "1 Main\u0000 St" }],
      ["notes", { notes: "Gate\u0000 42" }],
      ["customFields.vehicle_make", { customFields: { ...honda, vehicle_make: "Hon\u0000da" } }],
      ["customerName", { customerName: "Carla \ud83d" }],
      ["address", { address: "1 Main St \ud83d" }],
      ["notes", { notes: "Gate \ud83d" }],
      ["customFields.vehicle_make", { customFields: { ...honda, vehicle_make: "Honda \ud83d" } }],
    ];
    const edit = (fields: object) =>
      call(s.owner, "PATCH", `/v1/jobs/${saved.jobId}`, {
        businessId: s.businessId,
        ...base,
        ...fields,
      });

    const said: string[] = [];
    const note = async (route: string, path: string, response: Response) => {
      const { error } = (await response.json()) as Partial<ApiError>;
      const paths = error?.details?.map((one) => one.path).join();
      said.push(`${route} ${path}: ${response.status} ${error?.code} ${paths}`);
    };
    for (const [path, fields] of bad) {
      const body = () => jobBody(s, { ...base, ...fields });
      await note("create", path, await call(s.owner, "POST", "/v1/jobs", body()));
      await note("add", path, await add(s.ann, body()));
      // An edit has no name.
      if (path !== "customerName") await note("edit", path, await edit(fields));
    }

    expect(said).toEqual(
      bad.flatMap(([path]) =>
        ["create", "add", ...(path === "customerName" ? [] : ["edit"])].map(
          (route) => `${route} ${path}: 400 validation_failed ${path}`,
        ),
      ),
    );
    expect(await stateOf()).toEqual(before);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("control characters in the other job texts", () => {
  it("Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved (real database)", async () => {
    const s = await shop();
    const { businessId } = s;
    const { jobId, phone } = await sentJob(s, s.ann, SAVED);
    await arrive(s, s.ann, jobId);
    const customer = await customerOf(s, phone);
    const stateOf = async () => ({
      jobs: await db.admin`
        select id, status, cancel_reason from jobs.jobs where business_id = ${businessId}`,
      parts: await db.admin`select name from jobs.job_parts where business_id = ${businessId}`,
      moves: await db.admin`select id from ledger.entries where business_id = ${businessId}`,
      types: await db.admin`
        select id, name from jobs.job_types where business_id = ${businessId} order by id`,
      customers: await db.admin`
        select name, last_address from customers.customers where business_id = ${businessId}`,
      exports: await db.admin`
        select id from analytics.exports where business_id = ${businessId}`,
    });
    const before = await stateOf();
    const money = (name: string) => ({
      businessId,
      amountCents: 20_000,
      parts: [{ name, quantity: 1, costCents: 500, paidBy: "tech" }],
      paymentMethod: "card",
    });
    const newType = {
      businessId,
      icon: "key",
      durationMinutes: 30,
      priceMinCents: null,
      priceMaxCents: null,
    };
    const job = `/v1/jobs/${jobId}`;
    type Try = [route: string, path: string, ask: (text: string) => Response | Promise<Response>];
    const tries: Try[] = [
      ["closeJob", "parts.0.name", (name) => sendClose(s, s.ann, jobId, money(name))],
      [
        "closeJob",
        "cancelReason",
        (cancelReason) =>
          call(
            s.ann,
            "POST",
            `${job}/close`,
            { businessId, result: "customer_canceled", cancelReason },
            randomUUID(),
          ),
      ],
      [
        "previewJobClose",
        "parts.0.name",
        (name) => call(s.ann, "POST", `${job}/close-preview`, money(name)),
      ],
      [
        "cancelJob",
        "reason",
        (reason) => call(s.owner, "POST", `${job}/cancel`, { businessId, reason }),
      ],
      [
        "addJobType",
        "name",
        (name) => call(s.owner, "POST", "/v1/job-types", { ...newType, name }, randomUUID()),
      ],
      [
        "editJobType",
        "name",
        (name) => call(s.owner, "PATCH", `/v1/job-types/${s.type.id}`, { businessId, name }),
      ],
      [
        "editCustomer",
        "name",
        (name) => call(s.owner, "PATCH", `/v1/customers/${customer?.id}`, { businessId, name }),
      ],
      [
        "editCustomer",
        "lastAddress",
        (lastAddress) =>
          call(s.owner, "PATCH", `/v1/customers/${customer?.id}`, { businessId, lastAddress }),
      ],
      ["searchCustomers", "q", (q) => call(s.owner, "POST", "/v1/customers/search", { q })],
      ["searchJobs", "q", (q) => call(s.owner, "POST", "/v1/jobs/search", { q })],
      [
        "searchJobsTable",
        "q",
        (q) => call(s.owner, "POST", "/v1/jobs-table/search", { businessId, q }),
      ],
      ["exportJobs", "q", (q) => call(s.owner, "POST", "/v1/exports/jobs", { businessId, q })],
      [
        "queueJobsExport",
        "q",
        (q) => call(s.owner, "POST", "/v1/exports/jobs/queue", { id: randomUUID(), businessId, q }),
      ],
    ];
    const texts = { NUL: "Gate\u0000 42", half: "Gate 42 \ud83d" };

    const said: string[] = [];
    for (const [kind, text] of Object.entries(texts)) {
      for (const [route, path, ask] of tries) {
        const response = await ask(text);
        const { error } = (await response.json()) as Partial<ApiError>;
        const paths = error?.details?.map((one) => one.path).join();
        said.push(`${kind} ${route} ${path}: ${response.status} ${error?.code} ${paths}`);
      }
    }

    expect(said).toEqual(
      Object.keys(texts).flatMap((kind) =>
        tries.map(([route, path]) => `${kind} ${route} ${path}: 400 validation_failed ${path}`),
      ),
    );
    expect(await stateOf()).toEqual(before);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B553)
describe("own job before the lock", () => {
  const move = (s: Shop, who: Person, jobId: string) =>
    call(who, "POST", `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status: "on_the_way",
    });
  const customerLeft = (s: Shop, who: Person, jobId: string) =>
    call(
      who,
      "POST",
      `/v1/jobs/${jobId}/close`,
      { businessId: s.businessId, result: "customer_canceled", cancelReason: "Left" },
      randomUUID(),
    );
  /** Every call that locks a job it is given. */
  const lockers = {
    move,
    close: customerLeft,
    estimate: (s: Shop, who: Person, jobId: string) => document(s, who, jobId, "estimates"),
    invoice: (s: Shop, who: Person, jobId: string) => document(s, who, jobId, "invoices"),
  };
  const names = Object.keys(lockers) as (keyof typeof lockers)[];
  const said = async (name: string, response: Response) => {
    const { error } = (await response.json()) as Partial<ApiError>;
    return `${name}: ${response.status} ${error?.code ?? "ok"}`;
  };
  /** What a move, close, estimate or invoice would leave behind. */
  const leftOn = async (jobId: string) => {
    const [row] = await db.admin`
      select j.status, j.tech_id,
             (select count(*)::int from jobs.job_events e
               where e.job_id = j.id and e.to_status in ('on_the_way', 'canceled')) as events,
             (select count(*)::int from ledger.entries l where l.job_id = j.id) as moves,
             (select count(*)::int from jobs.estimates e where e.job_id = j.id) as estimates,
             (select count(*)::int from documents.invoices i where i.job_id = j.id) as invoices
        from jobs.jobs j where j.id = ${jobId}`;
    return row;
  };
  const untouched = (tech: Person) => ({
    status: "accepted",
    tech_id: tech.userId,
    events: 0,
    moves: 0,
    estimates: 0,
    invoices: 0,
  });

  it("Given another tech's job locked by another transaction, when a tech moves it, closes it, or starts an estimate or invoice on it, then 404 `not_found` at once, without waiting for the lock", async () => {
    const s = await shop();
    const { jobId } = await sentJob(s, s.dan);

    // The answers come while the lock is still held: one that waits runs into lock_timeout.
    const answers = await db.admin.begin(async (tx) => {
      await tx`select 1 from jobs.jobs where id = ${jobId} for update`;
      return Promise.all(
        names.map(async (name) => said(name, await lockers[name](s, s.ann, jobId))),
      );
    });

    expect(answers).toEqual(names.map((name) => `${name}: 404 not_found`));
    expect(await leftOn(jobId)).toEqual(untouched(s.dan));
  });

  it("Given a tech's move, close or estimate waits while the owner gives the job away, when it goes on, then 404 `not_found` and nothing is saved", async () => {
    const s = await shop();
    const toDan = { businessId: s.businessId, techId: s.dan.userId, allowOverlap: true };

    for (const name of ["move", "close", "estimate"] as const) {
      const { jobId } = await sentJob(s, s.ann);

      const [given, late] = await inOrderAtJobRow(db.admin, jobId, [
        () => call(s.owner, "POST", `/v1/jobs/${jobId}/take-back`, toDan),
        () => lockers[name](s, s.ann, jobId),
      ]);

      await ok(given as Response);
      expect(await said(name, late as Response)).toBe(`${name}: 404 not_found`);
      expect(await leftOn(jobId)).toEqual(untouched(s.dan));
    }
  });

  it("Given the tech's own job, or a caller with `job.view_all`, when they move, close or price it, then it works as before", async () => {
    const s = await shop();

    for (const who of [s.ann, s.owner]) {
      const { jobId } = await sentJob(s, s.ann);

      await ok(document(s, who, jobId, "estimates"), 201);
      await ok(document(s, who, jobId, "invoices"), 201);
      await ok(move(s, who, jobId));
      await ok(customerLeft(s, who, jobId));

      expect(await leftOn(jobId)).toMatchObject({
        status: "canceled",
        events: 2,
        estimates: 1,
        invoices: 1,
      });
    }
  });

  it("Given a caller without the action, when they move, close or price a job, then 42501 as before; from business B, 404 `not_found`", async () => {
    const a = await shop();
    const b = await shop(a.world);
    const anns = await sentJob(a, a.ann);
    const dans = await sentJob(a, a.dan);
    const all = async (s: Pick<Shop, "businessId">, who: Person, jobId: string) =>
      Promise.all(
        names.map(async (name) => said(name, await lockers[name](s as Shop, who, jobId))),
      );

    const elsewhere = [await all(a, b.ann, anns.jobId), await all(b, b.ann, anns.jobId)];
    // Taken away after the token was issued, so the database is what refuses.
    await db.admin`
      update identity.role_permissions p set deleted_at = now()
        from identity.roles r
       where r.id = p.role_id and r.business_id = ${a.businessId} and r.key = 'technician'
         and p.permission_key in ('job.update_status', 'job.close')`;
    const refusedNow = [await all(a, a.ann, anns.jobId), await all(a, a.ann, dans.jobId)];

    const each = (answer: string) => names.map((name) => `${name}: ${answer}`);
    expect(elsewhere).toEqual([each("404 not_found"), each("404 not_found")]);
    expect(refusedNow).toEqual([each("403 permission_denied"), each("403 permission_denied")]);
    expect(await leftOn(anns.jobId)).toEqual(untouched(a.ann));
    expect(await leftOn(dans.jobId)).toEqual(untouched(a.dan));
  });
});

describe("erase and audit", () => {
  it("Given the owner erases the customer after the close, then the typed name, address and email are gone too", async () => {
    const s = await shop();
    const { jobId, phone } = await added(s, TYPED);
    await close(s, s.ann, jobId);
    const customer = await customerOf(s, phone);

    const body = { businessId: s.businessId };
    await ok(call(s.owner, "POST", `/v1/customers/${customer?.id}/erase`, body));

    const [typed] = await db.admin`
      select customer_name, customer_address, customer_email
        from jobs.tech_adds where job_id = ${jobId}`;
    expect(typed).toEqual({ customer_name: null, customer_address: null, customer_email: null });
  });

  it('Given an add and an undo, then the audit rows say who did it and show personal fields only as "changed"', async () => {
    const s = await shop();
    const { jobId, phone } = await added(s, { ...TYPED, notes: "Gate 42" });
    await ok(undo(s, s.ann, jobId));

    const rows = await db.admin<{ table_name: string; action: string; actor_user_id: string }[]>`
      select l.table_name, l.action, l.actor_user_id, l.before, l.after from audit.log l
       where l.business_id = ${s.businessId}
         and l.table_name in ('jobs.jobs', 'jobs.tech_adds', 'customers.customers')`;

    const actions = rows.map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "jobs.jobs.insert",
        "jobs.jobs.update",
        "jobs.tech_adds.insert",
        "jobs.tech_adds.update",
        "customers.customers.insert",
        "customers.customers.update",
      ]),
    );
    expect(new Set(rows.map((row) => row.actor_user_id))).toEqual(new Set([s.ann.userId]));
    const text = JSON.stringify(rows);
    expect(text).toContain('"customer_name":"changed"');
    expect(text).toContain('"customer_address":"changed"');
    expect(text).toContain('"customer_email":"changed"');
    for (const secret of [TYPED.customerName, phone, "1 Main St", TYPED.customerEmail, "Gate 42"]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("permissions", () => {
  it("Given a tech, when they try to give the new job to someone else, or edit or cancel it, then 403", async () => {
    const s = await shop();
    const { jobId } = await added(s);
    const { businessId } = s;
    const toDan = { businessId, techId: s.dan.userId };

    const tries = [
      call(s.ann, "POST", `/v1/jobs/${jobId}/assign`, toDan),
      call(s.ann, "POST", `/v1/jobs/${jobId}/take-back`, toDan),
      call(s.ann, "POST", `/v1/jobs/${jobId}/offers`, { businessId, techIds: [s.dan.userId] }),
      call(s.ann, "PATCH", `/v1/jobs/${jobId}`, { businessId, address: "2 Other St" }),
      call(s.ann, "POST", `/v1/jobs/${jobId}/cancel`, { businessId, reason: "No" }),
    ];

    for (const answer of tries) await refused(answer, 403, "permission_denied");
    const [job] =
      await db.admin`select status, tech_id, address from jobs.jobs where id = ${jobId}`;
    expect(job).toEqual({
      status: "accepted",
      tech_id: s.ann.userId,
      address: "1 Main St, Austin",
    });
  });

  it("Given a tech B turned off with an old token, when they add or undo, then 403 and nothing is saved; a person not in B gets 404", async () => {
    const s = await shop();
    const stranger = (await shop(s.world)).ann;
    const { jobId } = await added(s);
    const who = { businessId: s.businessId, userId: s.ann.userId };
    await ok(call(s.owner, "POST", "/v1/members/disable", who));

    await refused(add(s.ann, jobBody(s)), 403, "permission_denied");
    await refused(undo(s, s.ann, jobId), 403, "permission_denied");
    await refused(add(stranger, jobBody(s)), 404, "not_found");
    await refused(undo(s, stranger, jobId), 404, "not_found");

    expect(await countOf("jobs.jobs", s.businessId)).toBe(1);
    expect(await countOf("customers.customers", s.businessId)).toBe(1);
  });

  it("Given a tech of A and B, when they add for B, then nothing of it is in A, for its owner or the tech", async () => {
    const a = await shop();
    const signedUp = await person(a.world);
    const made = await newBusiness(signedUp, "Bob Locks");
    const bob = await withNewToken(signedUp);
    const ann = await join(made.businessId, bob, a.ann, "Ann");
    const body = jobBody(made, TYPED);

    await ok(add(ann, body), 201);
    await noticesDue({ ...a, businessId: made.businessId });

    expect(await countOf("jobs.jobs", made.businessId)).toBe(1);
    expect(await countOf("jobs.jobs", a.businessId)).toBe(0);
    expect(await countOf("customers.customers", a.businessId)).toBe(0);
    expect(await search(a.owner)).toEqual([]);
    expect(await search(ann, { businessId: a.businessId })).toEqual([]);
    const notices = await noticesOf(body.id);
    expect(notices.map((n) => n.user_id)).toEqual([bob.userId]);
  });

  it("Given another tech of B, when they undo a job they did not add, or a job the owner sent, then 404", async () => {
    const s = await shop();
    const { jobId } = await added(s);
    const sent = await sentJob(s, s.dan);

    await refused(undo(s, s.dan, jobId), 404, "not_found");
    await refused(undo(s, s.dan, sent.jobId), 404, "not_found");

    expect(await countOf("jobs.jobs", s.businessId)).toBe(2);
  });
});

describe("the technician role of an old business", () => {
  it("Given a business made before or after this change, then its technician role holds `job.add_own` and not `job.create`", async () => {
    // Right after the catalog row: the migration that gives the action to techs is held back.
    const old = await startTestDb({ stopBefore: "20261223210001" });
    try {
      const made = async () => {
        const userId = await old.signUp(nextPhone());
        const businessId = randomUUID();
        const response = await old.app().request("/v1/businesses", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${(await old.tokenFor(userId)).bearer}`,
          },
          body: JSON.stringify({
            id: businessId,
            name: "Key Pro",
            timeZone: "America/Chicago",
            tradePack: "locksmith",
          }),
        });
        expect(response.status, await response.clone().text()).toBe(201);
        return businessId;
      };
      // By the call of that time: today's API sends the trade too (B537), which this database can't take.
      const before = randomUUID();
      await old
        .openDb(1)
        .asCaller(await old.signUp(nextPhone()), (query) =>
          query("select identity.create_business($1, $2, $3, $4::smallint)", [
            before,
            "Key Pro",
            "America/Chicago",
            35,
          ]),
        );

      await old.migrateRest();
      const after = await made();

      for (const businessId of [before, after]) {
        const keys = await old.admin<{ permission_key: string }[]>`
          select p.permission_key from identity.role_permissions p
            join identity.roles r on r.id = p.role_id
           where r.business_id = ${businessId} and r.key = 'technician'
             and p.deleted_at is null`;
        expect(keys.map((row) => row.permission_key).sort()).toEqual([
          "balance.view_own",
          "job.accept",
          "job.add_own",
          "job.close",
          "job.update_status",
        ]);
      }
    } finally {
      await old.stop();
    }
  });
});
