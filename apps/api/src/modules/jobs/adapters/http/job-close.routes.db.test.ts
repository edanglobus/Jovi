// Spec: agent-os/specs/2026-12-15-0059-idempotency-cleanup (acceptance "Two sends of one key").
// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (acceptance "Stored answers").
// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (acceptance "API"). The SQL rules: tax_on_top.sql.
import { randomUUID } from "node:crypto";
import type {
  ApiError,
  BusinessDetails,
  ClosePreview,
  Job,
  JobClose,
  JobDetail,
  JobWork,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import {
  expectNoCrash,
  inOrderAtJobRow,
  queueReceipt,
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

/** A job given to Ann (or `techId`), then moved by her through `steps`. */
async function annsJob(
  s: Shop,
  steps: ("on_the_way" | "arrived")[] = [],
  techId: string = s.ann.userId,
) {
  const jobId = await newJob(s);
  const assigned = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId,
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

// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866). Who reads it: next_time_notes.sql.
describe("a note for next time against the real database", () => {
  const NOTE = "Side gate sticks, lift it.";
  const send = (who: Person, method: string, path: string) =>
    who.app.request(path, { method, headers: { authorization: `Bearer ${who.bearer}` } });
  /** Ann's job of one customer at one address. */
  async function visit(s: Shop, sameCustomerAs?: string) {
    const jobId = await arrivedJob(s);
    if (sameCustomerAs) {
      await db.admin`update jobs.jobs j set customer_id = o.customer_id
        from jobs.jobs o where o.id = ${sameCustomerAs} and j.id = ${jobId}`;
    }
    return jobId;
  }

  it("given a close with a note sent twice, when the next job there is opened by the tech and the owner, then both read one note, and once removed neither does", async () => {
    const s = await shop();
    const first = await visit(s);
    const next = await visit(s, first);
    const key = randomUUID();
    const body = { ...closeBody(s, 20_000), nextTimeNote: `  ${NOTE} ` };
    const path = `/v1/jobs/${first}/close`;
    const at = `?businessId=${s.businessId}`;
    const read = async () => {
      const [work, detail] = [
        await send(s.ann, "GET", `/v1/jobs/${next}/work${at}`),
        await send(s.owner, "GET", `/v1/jobs/${next}${at}`),
      ];
      return {
        tech: ((await work.json()) as JobWork).nextTimeNote,
        owner: ((await detail.json()) as { job: JobDetail }).job.nextTimeNote,
      };
    };

    const before = await read();
    const sent = [
      await post(s.ann.app, s.ann.bearer, path, body, key),
      await post(s.ann.app, s.ann.bearer, path, body, key),
    ];
    const notes = await db.admin`select id from jobs.next_time_notes where job_id = ${first}`;
    const seen = await read();
    const gone = await send(s.owner, "DELETE", `/v1/next-time-notes/${notes[0]?.id}${at}`);
    const after = await read();
    const unknown = await send(s.owner, "DELETE", `/v1/next-time-notes/${randomUUID()}${at}`);

    expect(before).toEqual({ tech: null, owner: null });
    expect(sent.map((one) => one.status)).toEqual([200, 200]);
    expect(notes).toHaveLength(1);
    expect(seen.tech).toMatchObject({ text: NOTE, isMine: true });
    expect(seen.owner).toMatchObject({ text: NOTE, isMine: false });
    expect(gone.status).toBe(204);
    expect(after).toEqual({ tech: null, owner: null });
    expect(unknown.status).toBe(404);
  });
});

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

  // Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
  it("Given Olive's own job with cash to her and a $40.00 part she paid, when she closes it, sends it again and corrects the amount, then all is the business's and her balance never moves", async () => {
    const s = await earlyShop();
    const jobId = await annsJob(s, [], s.owner.userId);
    const key = randomUUID();
    const money = { paidTo: "business", techPercent: 0, techShareCents: 0, balanceChangeCents: 0 };

    const first = await closeEarly(s, s.owner, jobId, { paidTo: "tech" }, key);
    const again = await closeEarly(s, s.owner, jobId, { paidTo: "tech" }, key);
    const corrected = await correct(s, jobId, randomUUID(), 25_000);

    expect([first.status, again.status, corrected.status]).toEqual([200, 200, 200]);
    const answer = await first.json();
    expect(answer).toMatchObject({
      close: { money: { ...money, businessShareCents: 20_000, parts: [{ paidBy: "business" }] } },
    });
    expect(await again.json()).toEqual(answer);
    expect(await saved(jobId)).toMatchObject({
      amount: 25_000,
      techShare: 0,
      businessShare: 25_000,
      moves: [{ techId: s.owner.userId, cents: 0 }],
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

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535)
describe("a close is for the tech the owner saw", () => {
  /** Olive's shop: Dani (the shop's first tech) at 35%, Mike at 50%, both without `job.view_all`. */
  async function twoTechShop() {
    const s = await shop();
    const mike = await person();
    const phone = await db.admin`select phone from auth.users where id = ${mike.userId}`;
    const invite = await post(s.owner.app, s.owner.bearer, "/v1/invites", {
      businessId: s.businessId,
      phone: `+${phone[0]?.phone}`,
      name: "Mike",
    });
    expect(invite.status).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    expect((await post(mike.app, mike.bearer, "/v1/invites/join", { token })).status).toBe(200);
    for (const [userId, percent] of [
      [s.ann.userId, 35],
      [mike.userId, 50],
    ] as const) {
      await db.admin`
        update identity.memberships set tech_percent = ${percent}
         where business_id = ${s.businessId} and user_id = ${userId}`;
    }
    return {
      ...s,
      dani: s.ann,
      mike: { ...mike, bearer: (await db.tokenFor(mike.userId)).bearer },
      ownerAgain: { ...s.owner, app: db.app({ db: db.openDb(2) }) },
    };
  }
  type Two = Awaited<ReturnType<typeof twoTechShop>>;

  // One shop for all: each person opens a pool, and a shop per test runs out of connections.
  let s: Two;
  beforeAll(async () => {
    s = await twoTechShop();
  }, 60_000);

  const giveToMike = (s: Two, jobId: string) =>
    post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/take-back`, {
      businessId: s.businessId,
      techId: s.mike.userId,
      allowOverlap: true,
    });
  /** Dani's accepted job, given to Mike. */
  async function mikesJob(s: Two) {
    const jobId = await annsJob(s);
    const given = await giveToMike(s, jobId);
    expect(given.status, await given.clone().text()).toBe(200);
    return jobId;
  }

  /** $200.00 in cash with a $40.00 part the tech paid. */
  const money = (s: Two) => ({
    businessId: s.businessId,
    amountCents: 20_000,
    parts: [{ name: "Cylinder", quantity: 1, costCents: 4_000, paidBy: "tech" }],
    paymentMethod: "cash",
  });
  const doneFor = (s: Two, techId?: string) => ({
    ...money(s),
    result: "done",
    customerEmail: "dana@example.com",
    ...(techId ? { techId } : {}),
  });
  const canceledFor = (s: Two, techId: string) => ({
    businessId: s.businessId,
    result: "customer_canceled",
    cancelReason: "No one home",
    techId,
  });
  const closeAs = (caller: Person, jobId: string, body: unknown, key: string = randomUUID()) =>
    post(caller.app, caller.bearer, `/v1/jobs/${jobId}/close`, body, key);
  const previewAs = (s: Two, caller: Person, jobId: string, techId?: string) =>
    post(caller.app, caller.bearer, `/v1/jobs/${jobId}/close-preview`, {
      ...money(s),
      ...(techId ? { techId } : {}),
    });

  const movesOf = async (jobId: string) =>
    (
      await db.admin`
        select tech_id, cents from ledger.entries where job_id = ${jobId} order by created_at, id`
    ).map((move) => ({ techId: move.tech_id, cents: Number(move.cents) }));

  /** Everything a close may write, to compare before and after a refusal. */
  async function everythingOf(jobId: string) {
    const [row] = await db.admin`
      select to_jsonb(j) as job, c.email,
             (select count(*)::int from jobs.job_parts p where p.job_id = j.id) as parts,
             (select count(*)::int from jobs.job_events e where e.job_id = j.id) as events,
             (select count(*)::int from platform.outbox o
               where o.payload ->> 'jobId' = j.id::text) as outbox
        from jobs.jobs j join customers.customers c on c.id = j.customer_id
       where j.id = ${jobId}`;
    return { ...row, moves: await movesOf(jobId) };
  }

  const expectRefused = async (response: Response, code: string) => {
    expect(response.status, await response.clone().text()).toBe(409);
    expect(await codeOf(response)).toBe(code);
  };

  it("Given Dani's arrived job, when Olive closes it with Dani's id, then it is done with Dani's percent and the one ledger move is Dani's", async () => {
    const jobId = await arrivedJob(s);

    const response = await closeAs(s.owner, jobId, doneFor(s, s.dani.userId));

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({
      job: { status: "done" },
      close: { money: { techPercent: 35 } },
    });
    expect(await movesOf(jobId)).toEqual([{ techId: s.dani.userId, cents: -10_400 }]);
  });

  it("Given the job is Mike's now, when Olive closes it with Dani's id, as done or as customer canceled, then the answer is 409 `job_tech_changed` and nothing is saved: no status, money, parts, event, ledger move, customer email or outbox row", async () => {
    const jobId = await mikesJob(s);
    const before = await everythingOf(jobId);

    const done = await closeAs(s.owner, jobId, doneFor(s, s.dani.userId));
    const canceled = await closeAs(s.owner, jobId, canceledFor(s, s.dani.userId));

    await expectRefused(done, "job_tech_changed");
    await expectRefused(canceled, "job_tech_changed");
    expect(await everythingOf(jobId)).toEqual(before);
  });

  it("Given that 409, when the same key comes with Mike's id, then it closes once, with Mike's percent and move", async () => {
    const jobId = await mikesJob(s);
    const key = randomUUID();
    await expectRefused(
      await closeAs(s.owner, jobId, doneFor(s, s.dani.userId), key),
      "job_tech_changed",
    );

    const response = await closeAs(s.owner, jobId, doneFor(s, s.mike.userId), key);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({ close: { money: { techPercent: 50 } } });
    expect(await movesOf(jobId)).toEqual([{ techId: s.mike.userId, cents: -8_000 }]);
  });

  it("Given Olive's close with Dani's id waits at the job row behind a change to Mike, then it gets 409 `job_tech_changed` and there is no ledger move", async () => {
    const jobId = await annsJob(s);

    const [given, closed] = (await inOrderAtJobRow(db.admin, jobId, [
      () => giveToMike(s, jobId),
      () => closeAs(s.ownerAgain, jobId, doneFor(s, s.dani.userId)),
    ])) as [Response, Response];

    await expectNoCrash([given, closed]);
    expect(given.status).toBe(200);
    await expectRefused(closed, "job_tech_changed");
    expect(await movesOf(jobId)).toEqual([]);
  });

  it("Given the job is Mike's now, when a close comes without `techId`, then it closes for Mike as before", async () => {
    const jobId = await mikesJob(s);

    const response = await closeAs(s.owner, jobId, doneFor(s));

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await movesOf(jobId)).toEqual([{ techId: s.mike.userId, cents: -8_000 }]);
  });

  it("Given a close with Dani's id that landed, when the same key and body come again, then the answer is the closed job and there is one move", async () => {
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const first = await closeAs(s.owner, jobId, doneFor(s, s.dani.userId), key);

    const again = await closeAs(s.ownerAgain, jobId, doneFor(s, s.dani.userId), key);

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect(await movesOf(jobId)).toHaveLength(1);
  });

  it("Given the job is new, or Mike's and done, when Olive closes it with Dani's id, then the answer is 409 `illegal_status_change`", async () => {
    const fresh = await newJob(s);
    const done = await mikesJob(s);
    expect((await closeAs(s.owner, done, doneFor(s))).status).toBe(200);

    const onNew = await closeAs(s.owner, fresh, doneFor(s, s.dani.userId));
    const onDone = await closeAs(s.owner, done, doneFor(s, s.dani.userId));

    await expectRefused(onNew, "illegal_status_change");
    await expectRefused(onDone, "illegal_status_change");
  });

  it("Given Dani's id in upper case, when Olive closes Dani's job, then it closes", async () => {
    const jobId = await arrivedJob(s);

    const response = await closeAs(s.owner, jobId, doneFor(s, s.dani.userId.toUpperCase()));

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await movesOf(jobId)).toHaveLength(1);
  });

  it("Given Dani's job, when Olive asks for the preview with Dani's id, then it answers Dani's split", async () => {
    const jobId = await arrivedJob(s);

    const response = await previewAs(s, s.owner, jobId, s.dani.userId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({
      preview: { techPercent: 35, techShareCents: 9_600, balanceChangeCents: -10_400 },
    });
  });

  it("Given the job is Mike's now, when Olive asks for the preview with Dani's id, then the answer is 409 `job_tech_changed`; without `techId` it is Mike's split", async () => {
    const jobId = await mikesJob(s);

    const named = await previewAs(s, s.owner, jobId, s.dani.userId);
    const unnamed = await previewAs(s, s.owner, jobId);

    await expectRefused(named, "job_tech_changed");
    expect(unnamed.status).toBe(200);
    expect(await unnamed.json()).toMatchObject({
      preview: { techPercent: 50, techShareCents: 12_000 },
    });
  });

  it("Given a new job, when Olive asks for the preview with Dani's id, then the answer is 409 `illegal_status_change`", async () => {
    const jobId = await newJob(s);

    const response = await previewAs(s, s.owner, jobId, s.dani.userId);

    await expectRefused(response, "illegal_status_change");
  });

  it("Given the job is Mike's now, when Dani closes it or asks for its preview with Dani's id, then the answer is 404", async () => {
    const jobId = await mikesJob(s);

    const closed = await closeAs(s.dani, jobId, doneFor(s, s.dani.userId));
    const previewed = await previewAs(s, s.dani, jobId, s.dani.userId);

    expect([closed.status, previewed.status]).toEqual([404, 404]);
    expect(await movesOf(jobId)).toEqual([]);
  });

  it("Given a job of business A, when the owner of business B closes it or asks for its preview with its tech's id, then the answer is 404", async () => {
    const b = await shop();
    const jobId = await arrivedJob(s);
    const asB = { ...s, businessId: b.businessId };

    const closed = await closeAs(b.owner, jobId, doneFor(asB, s.dani.userId));
    const previewed = await previewAs(asB, b.owner, jobId, s.dani.userId);

    expect([closed.status, previewed.status]).toEqual([404, 404]);
    expect(await movesOf(jobId)).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-24-0620-customer-email-after-close (B496).
describe("a tech fills an empty customer email, never changes one", () => {
  /** A receipt and an invoice are only sent with the business's address. */
  const giveAddress = (s: Shop) => db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${s.businessId}`;
  /** The job's customer gets a saved email, as the owner would have typed it. */
  const saveEmail = (jobId: string, email: string) => db.admin`
    update customers.customers set email = ${email}
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  const emailOf = async (jobId: string) => {
    const [row] = await db.admin<{ email: string | null }[]>`
      select c.email from jobs.jobs j join customers.customers c on c.id = j.customer_id
       where j.id = ${jobId}`;
    return row?.email;
  };
  const closeWith = (
    s: Shop,
    caller: Person,
    jobId: string,
    customerEmail?: string,
    key: string = randomUUID(),
  ) =>
    post(
      caller.app,
      caller.bearer,
      `/v1/jobs/${jobId}/close`,
      { ...closeBody(s, 20_000), ...(customerEmail ? { customerEmail } : {}) },
      key,
    );
  /** The same answer but for what differs between any two jobs: ids, numbers and times. */
  const shapeOf = async (response: Response) =>
    (await response.text())
      .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "id")
      .replace(/\d{4}-\d\d-\d\dT[0-9:.+]+Z?/g, "time")
      .replace(/"number":\d+/g, '"number":0');

  it("Given a customer with a saved email, when the tech closes the job done with another `customerEmail`, then the close answers 200 as without it, the saved email stays and the receipt goes to the saved one", async () => {
    const s = await shop();
    await giveAddress(s);
    const email = createFakeEmailSender();
    const app = db.app({ db: db.openDb(2), email });
    const ann = { ...s.ann, app };
    const plain = await arrivedJob(s);
    const jobId = await arrivedJob(s);
    await saveEmail(plain, "plain@example.com");
    await saveEmail(jobId, "saved@example.com");

    const without = await closeWith(s, ann, plain);
    const response = await closeWith(s, ann, jobId, "ann@example.com");
    await queueReceipt(db.admin, jobId);
    await app.outbox.deliverDue();

    expect([without.status, response.status]).toEqual([200, 200]);
    expect(await shapeOf(response)).toBe(await shapeOf(without));
    expect(await emailOf(jobId)).toBe("saved@example.com");
    const to = email.sent.map((message) => message.to);
    expect(to).toContain("saved@example.com");
    expect(to).not.toContain("ann@example.com");
  });

  it("Given that closed job, when the tech sends its invoice, then the owner reads `sentTo` as the saved email", async () => {
    const s = await shop();
    await giveAddress(s);
    const jobId = await arrivedJob(s);
    await saveEmail(jobId, "saved@example.com");
    expect((await closeWith(s, s.ann, jobId, "ann@example.com")).status).toBe(200);
    const made = await post(
      s.ann.app,
      s.ann.bearer,
      `/v1/jobs/${jobId}/invoices`,
      { businessId: s.businessId, lines: [{ text: "Rekey", quantity: 1, unitCents: 20_000 }] },
      randomUUID(),
    );
    expect(made.status, await made.clone().text()).toBe(201);
    const { invoice } = (await made.json()) as { invoice: { id: string } };

    const sent = await post(
      s.ann.app,
      s.ann.bearer,
      `/v1/invoices/${invoice.id}/send`,
      { businessId: s.businessId },
      randomUUID(),
    );

    expect(sent.status, await sent.clone().text()).toBe(200);
    const read = await s.owner.app.request(
      `/v1/invoices/${invoice.id}?businessId=${s.businessId}`,
      {
        headers: { authorization: `Bearer ${s.owner.bearer}` },
      },
    );
    expect(await read.json()).toMatchObject({ invoice: { sentTo: "saved@example.com" } });
  });

  it("Given a customer with a saved email, when the owner closes the job done with another `customerEmail`, then the new one is saved", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    await saveEmail(jobId, "saved@example.com");

    const response = await closeWith(s, s.owner, jobId, "new@example.com");

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await emailOf(jobId)).toBe("new@example.com");
  });

  it("Given a person who owns A and is a tech in B, when they close a job for B with another `customerEmail`, then B's saved email stays; on their own job in A it is replaced", async () => {
    const a = await shop();
    const b = await shop();
    const [user] = await db.admin`select phone from auth.users where id = ${a.owner.userId}`;
    const invite = await post(b.owner.app, b.owner.bearer, "/v1/invites", {
      businessId: b.businessId,
      phone: `+${user?.phone}`,
      name: "Olive",
    });
    expect(invite.status, await invite.clone().text()).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    const joined = await post(a.owner.app, a.owner.bearer, "/v1/invites/join", { token });
    expect(joined.status, await joined.clone().text()).toBe(200);
    const both: Person = { ...a.owner, bearer: (await db.tokenFor(a.owner.userId)).bearer };
    const inB = await newJob(b);
    const assigned = await post(b.owner.app, b.owner.bearer, `/v1/jobs/${inB}/assign`, {
      businessId: b.businessId,
      techId: both.userId,
      allowOverlap: true,
    });
    expect(assigned.status, await assigned.clone().text()).toBe(200);
    for (const status of ["on_the_way", "arrived"]) {
      const moved = await post(both.app, both.bearer, `/v1/jobs/${inB}/status`, {
        businessId: b.businessId,
        status,
      });
      expect(moved.status, await moved.clone().text()).toBe(200);
    }
    const inA = await arrivedJob(a);
    await saveEmail(inB, "b-saved@example.com");
    await saveEmail(inA, "a-saved@example.com");

    const closedB = await closeWith(b, both, inB, "olive@example.com");
    const closedA = await closeWith(a, both, inA, "a-new@example.com");

    expect(closedB.status, await closedB.clone().text()).toBe(200);
    expect(closedA.status, await closedA.clone().text()).toBe(200);
    expect(await emailOf(inB)).toBe("b-saved@example.com");
    expect(await emailOf(inA)).toBe("a-new@example.com");
  });
});

describe("tax on top of a job's price (B718)", () => {
  async function call<T>(
    app: App,
    bearer: string,
    method: string,
    path: string,
    body?: object,
  ): Promise<{ status: number; body: T }> {
    const response = await app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${bearer}`,
        "idempotency-key": randomUUID(),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: (await response.json()) as T };
  }

  const signedIn = async (userId: string) => (await db.tokenFor(userId)).bearer;

  /** An owner with a tech at 40%, and jobs that tech has arrived at. */
  async function shop(app: App) {
    const ownerId = await db.signUp(nextPhone());
    const businessId = randomUUID();
    await call(app, await signedIn(ownerId), "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    });
    const owner = await signedIn(ownerId);
    const techPhone = nextPhone();
    const techId = await db.signUp(techPhone);
    const { body: invite } = await call<{ token: string }>(app, owner, "POST", "/v1/invites", {
      businessId,
      phone: techPhone,
      name: "Ann",
    });
    await call(app, await signedIn(techId), "POST", "/v1/invites/join", { token: invite.token });
    await db.admin`update identity.memberships set tech_percent = 40 where user_id = ${techId}`;
    const tech = await signedIn(techId);
    const [type] = await db.admin<{ id: string }[]>`
    insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
    values (${randomUUID()}, ${businessId}, 'plain', 'Lockout', 'key', 30) returning id`;

    const newJob = async (extra: object = {}) => {
      const { status, body } = await call<{ job: Job }>(app, owner, "POST", "/v1/jobs", {
        id: randomUUID(),
        businessId,
        phone: nextPhone(),
        customerEmail: "maria@example.com",
        address: "1 Main St, Austin",
        jobTypeId: type?.id,
        quotedPriceCents: 10000,
        ...extra,
      });
      expect(status, JSON.stringify(body)).toBe(201);
      return body.job;
    };
    const arrived = async (extra: object = {}) => {
      const job = await newJob(extra);
      await call(app, owner, "POST", `/v1/jobs/${job.id}/assign`, {
        businessId,
        techId,
        allowOverlap: true,
      });
      for (const status of ["on_the_way", "arrived"]) {
        const moved = await call(app, tech, "POST", `/v1/jobs/${job.id}/status`, {
          businessId,
          status,
        });
        expect(moved.status).toBe(200);
      }
      return job.id;
    };
    const money = { businessId, amountCents: 10000, parts: [], paymentMethod: "cash" };
    const close = (jobId: string, extra: object = {}, bearer = tech) =>
      call<{ job: Job; close: JobClose }>(app, bearer, "POST", `/v1/jobs/${jobId}/close`, {
        ...money,
        result: "done",
        ...extra,
      });
    const preview = (jobId: string, extra: object = {}) =>
      call<{ preview: ClosePreview }>(app, tech, "POST", `/v1/jobs/${jobId}/close-preview`, {
        ...money,
        ...extra,
      });
    const settings = (change: object, bearer = owner) =>
      call<{ business: BusinessDetails }>(
        app,
        bearer,
        "PATCH",
        `/v1/businesses/${businessId}`,
        change,
      );
    return { businessId, owner, tech, newJob, arrived, close, preview, settings };
  }

  it("Given a rate on create or edit, then the job detail answers it; null clears it; -1, 10001 or 8.25 is 400", async () => {
    const app = db.app();
    const s = await shop(app);
    const job = await s.newJob({ taxBasisPoints: 825 });
    const detail = async () =>
      (
        await call<{ job: JobDetail }>(
          app,
          s.owner,
          "GET",
          `/v1/jobs/${job.id}?businessId=${s.businessId}`,
        )
      ).body.job.taxBasisPoints;
    const edit = (taxBasisPoints: unknown) =>
      call<{ job: Job }>(app, s.owner, "PATCH", `/v1/jobs/${job.id}`, {
        businessId: s.businessId,
        taxBasisPoints,
      });

    expect([job.taxBasisPoints, await detail()]).toEqual([825, 825]);
    expect((await edit(700)).body.job.taxBasisPoints).toBe(700);
    for (const wrong of [-1, 10001, 8.25]) expect((await edit(wrong)).status).toBe(400);
    expect(await detail()).toBe(700);
    expect((await edit(null)).body.job.taxBasisPoints).toBeNull();
    expect(await detail()).toBeNull();
  });

  it("Given a tech closes their job with a rate, then the answer has rate, tax and total, and the preview before it has the same numbers; a close that sends no rate has no tax, also when the job had one", async () => {
    const app = db.app();
    const s = await shop(app);
    const jobId = await s.arrived({ taxBasisPoints: 825 });

    const before = await s.preview(jobId, { taxBasisPoints: 800 });
    const closed = await s.close(jobId, { taxBasisPoints: 800 });

    const tax = {
      taxBasisPoints: 800,
      taxCents: 800,
      totalCents: 10800,
      balanceChangeCents: -6800,
    };
    expect(before.body.preview).toMatchObject(tax);
    expect(closed.body.close.money).toMatchObject(tax);

    const other = await s.arrived({ taxBasisPoints: 825 });
    expect((await s.preview(other)).body.preview.taxCents).toBe(0);
    expect((await s.close(other)).body.close.money).toMatchObject({
      taxBasisPoints: null,
      totalCents: 10000,
    });
    const none = await s.arrived({ taxBasisPoints: 825 });
    expect((await s.close(none, { taxBasisPoints: null })).body.close.money).toMatchObject({
      taxBasisPoints: null,
      taxCents: 0,
      totalCents: 10000,
    });
  });

  it("Given the owner saves who keeps the tax, then the next read and the next close use it, and a correction of an earlier job doesn't; a tech gets 403, another business's owner 404", async () => {
    const app = db.app();
    const s = await shop(app);
    const other = await shop(app);
    const first = await s.arrived();
    await s.close(first, { taxBasisPoints: 800 });

    const saved = await s.settings({ techSharesTax: true });
    const readBack = await call<{ business: BusinessDetails }>(
      app,
      s.owner,
      "GET",
      `/v1/businesses/${s.businessId}`,
    );
    const second = await s.arrived();
    const closed = await s.close(second, { taxBasisPoints: 800 });
    const corrected = await call<{ close: JobClose; correctionCents: number }>(
      app,
      s.owner,
      "POST",
      `/v1/jobs/${first}/correct-amount`,
      { businessId: s.businessId, amountCents: 20000, reason: "Second lock" },
    );

    expect(saved.body.business.techSharesTax).toBe(true);
    expect(readBack.body.business.techSharesTax).toBe(true);
    expect(closed.body.close.money).toMatchObject({
      techShareCents: 4320,
      businessShareCents: 5680,
      balanceChangeCents: -6480,
    });
    expect(corrected.body.close.money).toMatchObject({
      taxCents: 1600,
      techShareCents: 8000,
      balanceChangeCents: -13600,
    });
    expect(corrected.body.correctionCents).toBe(-6800);
    expect((await s.settings({ techSharesTax: false }, s.tech)).status).toBe(403);
    expect((await s.settings({ techSharesTax: false }, other.owner)).status).toBe(404);
  });

  it("Given a done job with tax, when the owner previews a correction, then it has the tax now and after; 0 is no tax", async () => {
    const app = db.app();
    const s = await shop(app);
    const jobId = await s.arrived();
    await s.close(jobId, { taxBasisPoints: 800 });
    const preview = async (query: string) =>
      (
        await call<{ preview: { now: object; after: object | null } }>(
          app,
          s.owner,
          "GET",
          `/v1/jobs/${jobId}/correction-preview?businessId=${s.businessId}${query}`,
        )
      ).body.preview;

    expect(await preview("")).toMatchObject({ now: { totalCents: 10800 }, after: null });
    expect((await preview("&amountCents=20000")).after).toMatchObject({ taxCents: 1600 });
    expect((await preview("&taxBasisPoints=0")).after).toMatchObject({
      taxCents: 0,
      totalCents: 10000,
    });
    const path = `/v1/jobs/${jobId}/correction-preview?businessId=${s.businessId}`;
    for (const wrong of ["-1", "10001", "8.25"]) {
      const { status } = await call(app, s.owner, "GET", `${path}&taxBasisPoints=${wrong}`);
      expect(status).toBe(400);
    }

    await call(app, s.owner, "POST", `/v1/jobs/${jobId}/correct-amount`, {
      businessId: s.businessId,
      amountCents: 10000,
      taxBasisPoints: 500,
      reason: "Wrong rate",
    });
    const money = await call<{ money: object }>(
      app,
      s.owner,
      "GET",
      `/v1/jobs/${jobId}/money?businessId=${s.businessId}`,
    );
    expect(money.body.money).toMatchObject({
      amountCents: 10000,
      taxBasisPoints: 500,
      taxCents: 500,
      totalCents: 10500,
    });
  });

  it("Given a job closed with tax, when the owner sends the receipt, then the email has the total paid, and the page the tax", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ email } as Parameters<TestDb["app"]>[0]);
    const s = await shop(app);
    await s.settings({
      address: {
        street: "1 Oak St",
        city: "Austin",
        region: "TX",
        postalCode: "78701",
        country: "US",
      },
    });
    const jobId = await s.arrived();
    await s.close(jobId, { taxBasisPoints: 825 });

    const sent = await call(app, s.owner, "POST", `/v1/jobs/${jobId}/send-receipt`, {
      businessId: s.businessId,
    });

    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const text = email.sent.find((one) => one.subject.startsWith("Your receipt"))?.text ?? "";
    expect(text).toContain("$108.25 paid");
    const link = new URL(/https?:\S+\/r\/\S+/.exec(text)?.[0] ?? "");
    const page = await (await app.request(link.pathname)).text();
    expect(page).toContain("Tax 8.25%");
    expect(page).toContain("$108.25");
  });
});
