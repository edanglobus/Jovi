// Spec: agent-os/specs/2026-12-15-0059-idempotency-cleanup (acceptance "Two sends of one key").
// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (acceptance "Stored answers").
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  expectNoCrash,
  inOrderAtJobRow,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512556${String(8000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (app: App, bearer: string, path: string, body: unknown, key?: string) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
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

/** An owner and one tech who joined by invite. The tech gets a second pool: the app's retry. */
async function shop() {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerCaller: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const tech = await person();
  const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(ownerCaller.app, ownerCaller.bearer, "/v1/invites", {
    businessId,
    phone: `+${phone[0]?.phone}`,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
  expect(joined.status).toBe(200);
  const bearer = (await db.tokenFor(tech.userId)).bearer;
  const ann: Person = { ...tech, bearer };
  const annAgain: Person = { ...tech, bearer, app: db.app({ db: db.openDb(2) }) };
  return { businessId, owner: ownerCaller, ann, annAgain };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A new job of the shop, with nobody on it. */
async function newJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  expect(created.status, await created.clone().text()).toBe(201);
  return jobId;
}

/** A job given to Ann, then moved by her through `steps`. */
async function annsJob(s: Shop, steps: ("on_the_way" | "arrived")[] = []) {
  const jobId = await newJob(s);
  const assigned = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: s.ann.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of steps) {
    const moved = await post(s.ann.app, s.ann.bearer, `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  return jobId;
}

/** A job given to Ann and moved on the way, then arrived. */
const arrivedJob = (s: Shop) => annsJob(s, ["on_the_way", "arrived"]);

const closeBody = (s: Shop, amountCents: number) => ({
  businessId: s.businessId,
  result: "done",
  amountCents,
  parts: [],
  paymentMethod: "cash",
});

const close = (s: Shop, caller: Person, jobId: string, key: string, amountCents: number) =>
  post(caller.app, caller.bearer, `/v1/jobs/${jobId}/close`, closeBody(s, amountCents), key);

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

/** What the database kept: the job's status and amount, its ledger moves, the key's rows. */
async function kept(s: Shop, jobId: string, key: string) {
  const [job] = await db.admin`select status, amount_cents from jobs.jobs where id = ${jobId}`;
  const [moves] = await db.admin`
    select count(*)::int as n from ledger.entries where job_id = ${jobId} and kind = 'job'`;
  const [keys] = await db.admin`
    select count(*)::int as n from platform.idempotency_keys
     where business_id = ${s.businessId} and user_id = ${s.ann.userId} and key = ${key}`;
  return {
    status: job?.status,
    amountCents: Number(job?.amount_cents),
    ledgerMoves: moves?.n,
    keyRows: keys?.n,
  };
}

describe("two sends of one key against the real database", () => {
  it("given an arrived job and two closes with the same key and body held at the job row, when the row is let go, then both get 200 with the same answer, the job is closed once, it has one ledger move and the key has one row", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();

    const [first, second] = (await inOrderAtJobRow(db.admin, jobId, [
      () => close(s, s.ann, jobId, key, 20_000),
      () => close(s, s.annAgain, jobId, key, 20_000),
    ])) as [Response, Response];

    await expectNoCrash([first, second]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(await second.json()).toEqual(await first.json());
    expect(await kept(s, jobId, key)).toEqual({
      status: "done",
      amountCents: 20_000,
      ledgerMoves: 1,
      keyRows: 1,
    });
  });

  it("given an arrived job, when two closes with the same key and body start at the same time in 20 rounds (a new job and key each round), then every round gives two 200 with the same answer, one close and one ledger move, and no 500", async () => {
    const s = await shop();
    const rounds: { jobId: string; key: string; answers: Response[] }[] = [];

    for (let round = 0; round < 20; round++) {
      const jobId = await arrivedJob(s);
      const key = randomUUID();
      const answers = await Promise.all([
        close(s, s.ann, jobId, key, 20_000),
        close(s, s.annAgain, jobId, key, 20_000),
      ]);
      rounds.push({ jobId, key, answers });
    }

    for (const { jobId, key, answers } of rounds) {
      await expectNoCrash(answers);
      const [first, second] = answers as [Response, Response];
      expect([first.status, second.status]).toEqual([200, 200]);
      expect(await second.json()).toEqual(await first.json());
      expect(await kept(s, jobId, key)).toMatchObject({ status: "done", ledgerMoves: 1 });
    }
  }, 60_000);

  it("given an arrived job and two closes with the same key but other amounts held at the job row, when the row is let go, then the first gets 200 and the second gets 409 idempotency_key_reused, and the job keeps the first amount", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();

    const [first, second] = (await inOrderAtJobRow(db.admin, jobId, [
      () => close(s, s.ann, jobId, key, 20_000),
      () => close(s, s.annAgain, jobId, key, 25_000),
    ])) as [Response, Response];

    await expectNoCrash([first, second]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(await codeOf(second)).toBe("idempotency_key_reused");
    expect(await kept(s, jobId, key)).toMatchObject({ status: "done", amountCents: 20_000 });
  });
});

// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185), "Stored answers". An answer
// saved before B185 has no `number`; keys live 24 hours, so a retry in that window must still work.
const correct = (s: Shop, jobId: string, key: string, amountCents: number) =>
  post(
    s.owner.app,
    s.owner.bearer,
    `/v1/jobs/${jobId}/correct-amount`,
    { businessId: s.businessId, amountCents, reason: "Price fixed" },
    key,
  );

/** The job's saved number, read as the superuser. */
async function numberOf(jobId: string) {
  const [job] = await db.admin`select number from jobs.jobs where id = ${jobId}`;
  return Number(job?.number);
}

/** Makes a stored answer look like one saved before B185: its job has no number. */
async function dropStoredNumber(s: Shop, userId: string, key: string) {
  await db.admin`
    update platform.idempotency_keys set answer = answer #- '{job,number}'
     where business_id = ${s.businessId} and user_id = ${userId} and key = ${key}`;
}

const jobNumberOf = async (response: Response) =>
  ((await response.clone().json()) as { job: { number?: number } }).job.number;

describe("stored answers carry the job number", () => {
  it("given a close answer stored before this change (no `number`), when the same key is sent again, then the answer carries the job's number", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    expect((await close(s, s.ann, jobId, key, 20_000)).status).toBe(200);
    await dropStoredNumber(s, s.ann.userId, key);

    const again = await close(s, s.annAgain, jobId, key, 20_000);

    await expectNoCrash([again]);
    expect(again.status).toBe(200);
    expect(await jobNumberOf(again)).toBe(await numberOf(jobId));
  });

  it("given a correct answer stored before this change (no `number`), when the same key is sent again, then the answer carries the job's number", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    expect((await close(s, s.ann, jobId, randomUUID(), 20_000)).status).toBe(200);
    const key = randomUUID();
    expect((await correct(s, jobId, key, 25_000)).status).toBe(200);
    await dropStoredNumber(s, s.owner.userId, key);

    const again = await correct(s, jobId, key, 25_000);

    await expectNoCrash([again]);
    expect(again.status).toBe(200);
    expect(await jobNumberOf(again)).toBe(await numberOf(jobId));
  });

  it("given a close answer stored with `number`, when the same key is sent again, then the same answer comes back", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const first = await close(s, s.ann, jobId, key, 20_000);

    const again = await close(s, s.annAgain, jobId, key, 20_000);

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await jobNumberOf(first)).toBe(await numberOf(jobId));
    expect(await again.json()).toEqual(await first.json());
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). Optional customer email at close.
describe("customer email through POST /v1/jobs/{jobId}/close on a real database", () => {
  /** The email saved on the job's customer; to_jsonb so a missing column reads as undefined. */
  const emailOfJob = async (jobId: string) => {
    const [row] = await db.admin<{ email: string | null }[]>`
      select to_jsonb(c) -> 'email' as email
        from jobs.jobs j join customers.customers c on c.id = j.customer_id
       where j.id = ${jobId}`;
    return row?.email;
  };
  /** Updates that wrote the email; the customer's insert row lists every column, so it is left out. */
  const emailAuditRows = async (jobId: string) => {
    const [row] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from audit.log l
        join jobs.jobs j on j.customer_id = l.row_id
       where j.id = ${jobId} and l.action = 'customers.customers.update'
         and l.changed_columns @> array['email']`;
    return row?.n;
  };
  const closeWith = (s: Shop, jobId: string, key: string, more: Record<string, unknown>) =>
    post(
      s.ann.app,
      s.ann.bearer,
      `/v1/jobs/${jobId}/close`,
      { ...closeBody(s, 20000), ...more },
      key,
    );

  it("Given a tech with their own arrived job, when they close it done with customerEmail, then the job's customer is saved with that email", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);

    const response = await closeWith(s, jobId, randomUUID(), { customerEmail: "Dana@Example.com" });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await emailOfJob(jobId)).toBe("dana@example.com");
  });

  it("Given a tech with their own arrived job, when they close it done without customerEmail, then the customer's saved email stays", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const first = await arrivedJob(s);
    await closeWith(s, first, randomUUID(), { customerEmail: "carla@example.com" });
    await db.admin`
      update jobs.jobs set customer_id = (select customer_id from jobs.jobs where id = ${first})
       where id = ${jobId}`;

    const response = await closeWith(s, jobId, randomUUID(), {});

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await emailOfJob(jobId)).toBe("carla@example.com");
  });

  it("Given a done close with customerEmail, when the same Idempotency-Key is sent again, then the same answer comes back and the email is written once", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const first = await closeWith(s, jobId, key, { customerEmail: "dana@example.com" });

    const again = await closeWith(s, jobId, key, { customerEmail: "dana@example.com" });

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect(await emailOfJob(jobId)).toBe("dana@example.com");
    expect(await emailAuditRows(jobId)).toBe(1);
  });

  it("Given a tech without customer.view, when they close their job done with customerEmail, then the email is saved and nothing in the answer shows the customer's email", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const [rights] = await db.admin<{ n: number }[]>`
      select count(*)::int as n from identity.memberships m
        join identity.role_permissions p on p.role_id = m.role_id
       where m.user_id = ${s.ann.userId} and p.permission_key = 'customer.view'`;

    const response = await closeWith(s, jobId, randomUUID(), { customerEmail: "dana@example.com" });

    expect(rights?.n).toBe(0);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("dana@example.com");
    expect(await emailOfJob(jobId)).toBe("dana@example.com");
  });

  it("Given a tech, when they open the work view of their job, then the contact shows name and phone, and email stays null on a job the tech did not create (#310)", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    await closeWith(s, jobId, randomUUID(), { customerEmail: "dana@example.com" });
    const other = await arrivedJob(s);
    await db.admin`
      update jobs.jobs set customer_id = (select customer_id from jobs.jobs where id = ${jobId})
       where id = ${other}`;

    const response = await s.ann.app.request(`/v1/jobs/${other}/work?businessId=${s.businessId}`, {
      headers: { authorization: `Bearer ${s.ann.bearer}` },
    });

    expect(response.status, await response.clone().text()).toBe(200);
    const answer = (await response.json()) as { customer: Record<string, unknown> | null };
    expect(Object.keys(answer.customer ?? {}).sort()).toEqual(["email", "name", "phone"]);
    expect(answer.customer?.email).toBeNull();
    expect(await emailOfJob(other)).toBe("dana@example.com");
  });
});

// Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433), "Close answer".
describe("what a close answers", () => {
  interface Answer {
    job: { address: string; notes: string | null; customFields: Record<string, unknown> };
    close: { money: { amountCents: number } | null };
  }
  const answerOf = async (response: Response) => {
    expect(response.status, await response.clone().text()).toBe(200);
    return (await response.json()) as Answer;
  };
  /** An arrived job with every detail a hidden answer drops. */
  const detailedJob = async (s: Shop) => {
    const jobId = await arrivedJob(s);
    await db.admin`
      update jobs.jobs set notes = 'Gate code 1234', custom_fields = '{"car_make": "Honda"}'
       where id = ${jobId}`;
    return jobId;
  };
  const hidden = { address: "", notes: null, customFields: {} };
  const shown = {
    address: "1 Main St, Austin",
    notes: "Gate code 1234",
    customFields: { car_make: "Honda" },
  };

  it('Given a tech, when they close a job (done, and customer canceled), then the answer has the job with address "", notes null and custom fields empty, and the money as before', async () => {
    const s = await shop();
    const jobs = [await detailedJob(s), await detailedJob(s)] as const;
    const canceled = {
      businessId: s.businessId,
      result: "customer_canceled",
      cancelReason: "No one home",
    };

    const done = await answerOf(await close(s, s.ann, jobs[0], randomUUID(), 20_000));
    const called = await answerOf(
      await post(s.ann.app, s.ann.bearer, `/v1/jobs/${jobs[1]}/close`, canceled, randomUUID()),
    );

    expect(done.job).toMatchObject(hidden);
    expect(called.job).toMatchObject(hidden);
    expect([done.close.money?.amountCents, called.close.money]).toEqual([20_000, null]);
  });

  it("Given the same close sent again with the same key, then the answer hides the same", async () => {
    const s = await shop();
    const jobId = await detailedJob(s);
    const key = randomUUID();
    await answerOf(await close(s, s.ann, jobId, key, 20_000));

    const again = await answerOf(await close(s, s.annAgain, jobId, key, 20_000));

    expect(again.job).toMatchObject(hidden);
  });

  it("Given the owner closes or corrects a job, then the answer has address, notes and custom fields", async () => {
    const s = await shop();
    const jobId = await detailedJob(s);

    const closed = await answerOf(await close(s, s.owner, jobId, randomUUID(), 20_000));
    const corrected = await answerOf(await correct(s, jobId, randomUUID(), 25_000));

    expect(closed.job).toMatchObject(shown);
    expect(corrected.job).toMatchObject(shown);
  });
});

// Spec: agent-os/specs/2026-12-23-0951-owner-close-early (B508): the HTTP, money, retry and race
// lines. The database side is supabase/tests/owner_close_early.sql.
describe("an owner closes a job before Arrived", () => {
  /** A shop where Ann gets 35%, and Olive has a second pool for her second screen. */
  async function earlyShop() {
    const s = await shop();
    await db.admin`
      update identity.memberships set tech_percent = 35
       where business_id = ${s.businessId} and user_id = ${s.ann.userId}`;
    const ownerAgain: Person = { ...s.owner, app: db.app({ db: db.openDb(2) }) };
    return { ...s, ownerAgain };
  }

  const part = { name: "Cylinder", quantity: 1, costCents: 4_000, paidBy: "tech" };
  /** A done close of $200.00 in cash with a $40.00 part Ann paid, unless `more` says other. */
  const earlyBody = (s: Shop, more: Record<string, unknown> = {}) => ({
    ...closeBody(s, 20_000),
    parts: [part],
    ...more,
  });
  const closeEarly = (
    s: Shop,
    caller: Person,
    jobId: string,
    more: Record<string, unknown> = {},
    key: string = randomUUID(),
  ) => post(caller.app, caller.bearer, `/v1/jobs/${jobId}/close`, earlyBody(s, more), key);

  const setOff = (s: Shop, jobId: string) =>
    post(s.ann.app, s.ann.bearer, `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status: "on_the_way",
    });

  /** What the database kept of a job: its status, money, moves, steps and customer messages. */
  async function saved(jobId: string) {
    const [job] = await db.admin`
      select status, amount_cents, tech_share_cents, business_share_cents
        from jobs.jobs where id = ${jobId}`;
    const moves = await db.admin`
      select tech_id, cents from ledger.entries where job_id = ${jobId} order by created_at, id`;
    const events = await db.admin`
      select from_status, to_status from jobs.job_events
       where job_id = ${jobId} and from_status is not null order by occurred_at, id`;
    const messages = await db.admin`
      select name from platform.outbox
       where payload ->> 'jobId' = ${jobId} and name in ('JobMovedOnTheWay', 'JobDone') order by name`;
    const cents = (value: unknown) => (value === null ? null : Number(value));
    return {
      status: job?.status,
      amount: cents(job?.amount_cents),
      techShare: cents(job?.tech_share_cents),
      businessShare: cents(job?.business_share_cents),
      moves: moves.map((move) => ({ techId: move.tech_id, cents: Number(move.cents) })),
      steps: events.map((event) => `${event.from_status} > ${event.to_status}`),
      messages: messages.map((message) => message.name),
    };
  }

  const nothingSaved = { amount: null, techShare: null, businessShare: null, moves: [] };

  it("Given Ann's accepted job, when Olive posts a done close, then the answer is 200 with the job done and the split", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.owner, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { id: jobId, status: "done" },
      close: {
        result: "done",
        closedBy: s.owner.userId,
        money: { techPercent: 35, techShareCents: 9_600, businessShareCents: 10_400 },
      },
    });
  });

  it("Given a new job, when Olive posts a done close, then the answer is 409 `illegal_status_change`", async () => {
    const s = await earlyShop();
    const jobId = await newJob(s);

    const response = await closeEarly(s, s.owner, jobId);

    expect(response.status).toBe(409);
    expect(await codeOf(response)).toBe("illegal_status_change");
    expect(await saved(jobId)).toMatchObject({ status: "new", ...nothingSaved });
  });

  it("Given an accepted job, a preview and a close with the same amount, parts and method, then both have the same split", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);
    const { result: _result, ...previewBody } = earlyBody(s);

    const previewed = await post(
      s.owner.app,
      s.owner.bearer,
      `/v1/jobs/${jobId}/close-preview`,
      previewBody,
    );
    const closed = await closeEarly(s, s.owner, jobId);

    expect(previewed.status, await previewed.clone().text()).toBe(200);
    expect(closed.status, await closed.clone().text()).toBe(200);
    const { preview } = (await previewed.json()) as { preview: Record<string, unknown> };
    const { close: made } = (await closed.json()) as { close: { money: Record<string, unknown> } };
    const splitOf = (money: Record<string, unknown>) => ({
      amountCents: money.amountCents,
      partsCents: money.partsCents,
      paidTo: money.paidTo,
      techPercent: money.techPercent,
      techShareCents: money.techShareCents,
      businessShareCents: money.businessShareCents,
      balanceChangeCents: money.balanceChangeCents,
    });
    expect(splitOf(preview)).toEqual(splitOf(made.money));
  });

  it("Given Ann at 35%, $200.00 in cash and a $40.00 part Ann paid, when Olive closes the accepted job, then Ann's share is $96.00, the business's $104.00, and one ledger move of -$104.00 is Ann's", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.owner, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await saved(jobId)).toMatchObject({
      techShare: 9_600,
      businessShare: 10_400,
      moves: [{ techId: s.ann.userId, cents: -10_400 }],
    });
  });

  it("Given the same job paid by card, then the one move is +$96.00", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.owner, jobId, { paymentMethod: "card" });

    expect(response.status, await response.clone().text()).toBe(200);
    expect((await saved(jobId)).moves).toEqual([{ techId: s.ann.userId, cents: 9_600 }]);
  });

  it("Given $0 and no parts, when Olive closes an accepted job, then it is done with one move of 0", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.owner, jobId, { amountCents: 0, parts: [] });

    expect(response.status, await response.clone().text()).toBe(200);
    const kept = await saved(jobId);
    expect(kept.status).toBe("done");
    expect(kept.moves.map((move) => Math.abs(move.cents))).toEqual([0]);
  });

  it("Given parts above the amount and no confirm, when Olive closes an accepted job, then the answer is 409 `parts_above_amount_not_confirmed` and the job stays accepted", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.owner, jobId, { amountCents: 3_000 });

    expect(response.status).toBe(409);
    expect(await codeOf(response)).toBe("parts_above_amount_not_confirmed");
    expect(await saved(jobId)).toMatchObject({ status: "accepted", ...nothingSaved });
  });

  it("Given a job closed early, when Olive corrects the amount, then the split and the ledger follow as for any done job", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);
    const closed = await closeEarly(s, s.owner, jobId);
    expect(closed.status, await closed.clone().text()).toBe(200);

    const corrected = await correct(s, jobId, randomUUID(), 25_000);

    // $210.00 after the part: 35% is $73.50, plus Ann's $40.00 back.
    expect(corrected.status, await corrected.clone().text()).toBe(200);
    expect(await saved(jobId)).toMatchObject({
      status: "done",
      amount: 25_000,
      techShare: 11_350,
      businessShare: 13_650,
      moves: [
        { techId: s.ann.userId, cents: -10_400 },
        { techId: s.ann.userId, cents: -3_250 },
      ],
    });
  });

  it("Given an accepted job closed early, when the same key and body come again, then the answer is the same and there is one event and one move", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);
    const key = randomUUID();
    const first = await closeEarly(s, s.owner, jobId, {}, key);

    const again = await closeEarly(s, s.ownerAgain, jobId, {}, key);

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
    const kept = await saved(jobId);
    expect(kept.steps).toEqual(["new > accepted", "accepted > done"]);
    expect(kept.moves).toHaveLength(1);
  });

  it("Given two closes of one accepted job with different keys held at the job row, then the first gets 200, the second 409, and there is one move", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const [first, second] = (await inOrderAtJobRow(db.admin, jobId, [
      () => closeEarly(s, s.owner, jobId),
      () => closeEarly(s, s.ownerAgain, jobId, { amountCents: 25_000 }),
    ])) as [Response, Response];

    await expectNoCrash([first, second]);
    expect([first.status, second.status]).toEqual([200, 409]);
    expect(await codeOf(second)).toBe("illegal_status_change");
    expect(await saved(jobId)).toMatchObject({
      amount: 20_000,
      moves: [{ techId: s.ann.userId, cents: -10_400 }],
    });
  });

  it("Given Ann's move to on the way waits at the job row behind Olive's close, then Ann gets 409, no event is written and no `JobMovedOnTheWay` row", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const [closed, moved] = (await inOrderAtJobRow(db.admin, jobId, [
      () => closeEarly(s, s.owner, jobId),
      () => setOff(s, jobId),
    ])) as [Response, Response];

    await expectNoCrash([closed, moved]);
    expect([closed.status, moved.status]).toEqual([200, 409]);
    expect(await codeOf(moved)).toBe("illegal_status_change");
    const kept = await saved(jobId);
    expect(kept.steps).toEqual(["new > accepted", "accepted > done"]);
    expect(kept.messages).not.toContain("JobMovedOnTheWay");
  });

  it("Given Ann's own close waits at the job row behind Olive's close, then Ann gets 409 and there is one move", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const [olives, anns] = (await inOrderAtJobRow(db.admin, jobId, [
      () => closeEarly(s, s.owner, jobId),
      () => closeEarly(s, s.ann, jobId),
    ])) as [Response, Response];

    await expectNoCrash([olives, anns]);
    expect([olives.status, anns.status]).toEqual([200, 409]);
    expect(await codeOf(anns)).toBe("illegal_status_change");
    expect((await saved(jobId)).moves).toHaveLength(1);
  });

  it("Given the job was taken back and is new, when Olive's close arrives, then the answer is 409 and nothing is saved", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);
    const takeBack = () =>
      post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/take-back`, {
        businessId: s.businessId,
      });

    const [taken, closed] = (await inOrderAtJobRow(db.admin, jobId, [
      takeBack,
      () => closeEarly(s, s.ownerAgain, jobId),
    ])) as [Response, Response];

    await expectNoCrash([taken, closed]);
    expect([taken.status, closed.status]).toEqual([200, 409]);
    expect(await codeOf(closed)).toBe("illegal_status_change");
    expect(await saved(jobId)).toMatchObject({ status: "new", ...nothingSaved });
  });

  it("Given an early close with `customerEmail`, then the email is saved on the customer and no receipt is queued", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.owner, jobId, { customerEmail: "Dana@Example.com" });

    expect(response.status, await response.clone().text()).toBe(200);
    const [customer] = await db.admin`
      select c.email from jobs.jobs j join customers.customers c on c.id = j.customer_id
       where j.id = ${jobId}`;
    expect(customer?.email).toBe("dana@example.com");
    expect((await saved(jobId)).messages).toEqual([]);
  });

  it("Given Ann's accepted job, when Ann posts a done close, then the answer is 409 `illegal_status_change`", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s);

    const response = await closeEarly(s, s.ann, jobId);

    expect(response.status).toBe(409);
    expect(await codeOf(response)).toBe("illegal_status_change");
    expect(await saved(jobId)).toMatchObject({ status: "accepted", ...nothingSaved });
  });
});
