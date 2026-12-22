// Spec: agent-os/specs/2026-12-22-1400-estimates. Route tests on a real database: the money,
// numbers and frozen copy live in SQL, so a fake repo would only test itself.
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  type Estimate,
  estimateSchema,
  MAX_CLOSE_CENTS,
  MAX_QUOTED_PRICE_CENTS,
  TECH_CONTACT_HOURS,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

type App = ReturnType<TestDb["app"]>;

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

let phoneCount = 0;
const nextPhone = () => `+1512557${String(1000 + phoneCount++).padStart(4, "0")}`;

const call = (who: Person, method: string, path: string, body?: unknown, key?: string) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function person(app?: App): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: app ?? db.app({ db: db.openDb(2) }) };
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

/** An owner and one tech (Ann) who joined by invite. */
async function shop(ownerApp?: App) {
  const signedUp = await person(ownerApp);
  const businessId = randomUUID();
  await expectStatus(
    await call(signedUp, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  const owner = { ...signedUp, bearer: (await db.tokenFor(signedUp.userId)).bearer };

  const tech = await person();
  const [user] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await expectStatus(
    await call(owner, "POST", "/v1/invites", { businessId, phone: `+${user?.phone}`, name: "Ann" }),
    201,
  );
  const { token } = (await invite.json()) as { token: string };
  await expectStatus(await call(tech, "POST", "/v1/invites/join", { token }), 200);
  const ann = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, owner, ann };
}

type Shop = Awaited<ReturnType<typeof shop>>;

async function newJob(s: Shop, options: { email?: string | null; quotedPriceCents?: number } = {}) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const phone = nextPhone();
  await expectStatus(
    await call(s.owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone,
      customerName: "Carla Customer",
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
      ...(options.quotedPriceCents ? { quotedPriceCents: options.quotedPriceCents } : {}),
    }),
    201,
  );
  const email = options.email === undefined ? "carla@example.com" : options.email;
  await db.admin`
    update customers.customers set email = ${email}
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  return jobId;
}

async function assign(s: Shop, jobId: string) {
  await expectStatus(
    await call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId: s.businessId,
      techId: s.ann.userId,
      allowOverlap: true,
    }),
    200,
  );
}

const exampleLines = [
  { text: "Rekey cylinder", quantity: 2, unitCents: 4500 },
  { text: "Smart lock", quantity: 1, unitCents: 24900 },
  { text: "Install labor", quantity: 1, unitCents: 9500 },
];

const create = (s: Shop, who: Person, jobId: string, body: object = {}) =>
  call(
    who,
    "POST",
    `/v1/jobs/${jobId}/estimates`,
    { businessId: s.businessId, ...body },
    randomUUID(),
  );
const edit = (s: Shop, who: Person, id: string, body: object) =>
  call(who, "PATCH", `/v1/estimates/${id}`, { businessId: s.businessId, ...body });
const send = (s: Shop, who: Person, id: string, key: string = randomUUID()) =>
  call(who, "POST", `/v1/estimates/${id}/send`, { businessId: s.businessId }, key);
const revise = (s: Shop, who: Person, id: string, key: string = randomUUID()) =>
  call(who, "POST", `/v1/estimates/${id}/revise`, { businessId: s.businessId }, key);
const read = (s: Shop, who: Person, id: string) =>
  call(who, "GET", `/v1/estimates/${id}?businessId=${s.businessId}`);
const readForJob = (s: Shop, who: Person, jobId: string) =>
  call(who, "GET", `/v1/jobs/${jobId}/estimate?businessId=${s.businessId}`);

async function answer(response: Response, status = 200): Promise<Estimate> {
  await expectStatus(response, status);
  return ((await response.json()) as { estimate: Estimate }).estimate;
}

async function refused(response: Response, status: number, code: string) {
  await expectStatus(response, status);
  expect(((await response.json()) as ApiError).error.code).toBe(code);
}

/** A job with a draft that has the example lines. */
async function draft(s: Shop, body: object = {}, who: Person = s.owner) {
  const jobId = await newJob(s);
  const estimate = await answer(
    await create(s, who, jobId, { lines: exampleLines, taxBasisPoints: 825, ...body }),
    201,
  );
  return { jobId, estimate };
}

async function sent(s: Shop, body: object = {}) {
  const made = await draft(s, body);
  return { jobId: made.jobId, estimate: await answer(await send(s, s.owner, made.estimate.id)) };
}

async function decide(s: Shop, estimateId: string, decision: "approved" | "declined") {
  await db.admin`select jobs.decide_estimate(${s.businessId}, ${estimateId}, ${decision})`;
}

/** Moves a sent copy 40 days back, so its 30 days are over. Skips the frozen trigger. */
async function expire(estimateId: string) {
  await db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`
      update jobs.estimates
         set sent_at = sent_at - interval '40 days', valid_until = valid_until - interval '40 days'
       where id = ${estimateId}`;
  });
}

const countFor = async (s: Shop) => {
  const [row] = await db.admin<{ n: number }[]>`
    select count(*)::int as n from jobs.estimates where business_id = ${s.businessId}`;
  return row?.n;
};

/** Ends the job one of the three ways that settle its price. */
async function endJob(s: Shop, jobId: string, end: "done" | "canceled" | "deleted") {
  if (end === "deleted") {
    await db.admin`update jobs.jobs set deleted_at = now() where id = ${jobId}`;
    return;
  }
  if (end === "canceled") {
    const body = { businessId: s.businessId, reason: "Changed mind" };
    await expectStatus(await call(s.owner, "POST", `/v1/jobs/${jobId}/cancel`, body), 200);
    return;
  }
  await assign(s, jobId);
  for (const status of ["on_the_way", "arrived"]) {
    await expectStatus(
      await call(s.ann, "POST", `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status }),
      200,
    );
  }
  const body = {
    businessId: s.businessId,
    result: "done",
    amountCents: 20_000,
    parts: [],
    paymentMethod: "cash",
  };
  await expectStatus(await call(s.ann, "POST", `/v1/jobs/${jobId}/close`, body, randomUUID()), 200);
}

describe("estimates: create and read", () => {
  it("Given an owner and an open job, when they create an estimate with three lines, tax 825 and a note, then it answers 201 with status draft, version 1, subtotalCents 43400, taxCents 3581, totalCents 46981, validDays 30, sentAt, validUntil and decidedAt null", async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const response = await create(s, s.owner, jobId, {
      lines: exampleLines,
      taxBasisPoints: 825,
      note: "Parts in stock",
    });

    const estimate = await answer(response, 201);
    expect(estimate).toMatchObject({
      businessId: s.businessId,
      jobId,
      status: "draft",
      version: 1,
      previousVersionId: null,
      subtotalCents: 43_400,
      taxBasisPoints: 825,
      taxCents: 3581,
      totalCents: 46_981,
      validDays: 30,
      note: "Parts in stock",
      sentAt: null,
      validUntil: null,
      decidedAt: null,
    });
  });

  it("Given a business with no estimates, when its first estimate is created, then its number is 1001; the next estimate in that business is 1002, and another business's first is 1001 too", async () => {
    const s = await shop();
    const other = await shop();

    const first = await draft(s);
    const second = await draft(s);
    const elsewhere = await draft(other);

    expect([first, second, elsewhere].map((made) => made.estimate.number)).toEqual([
      1001, 1002, 1001,
    ]);
  });

  it("Given two estimates created at once in one business, when both save, then they get two different numbers", async () => {
    const s = await shop();
    const jobs = [await newJob(s), await newJob(s)] as const;
    const again = { ...s.owner, app: db.app({ db: db.openDb(2) }) };

    const answers = await Promise.all([create(s, s.owner, jobs[0]), create(s, again, jobs[1])]);

    const numbers = await Promise.all(answers.map(async (r) => (await answer(r, 201)).number));
    expect(numbers.sort()).toEqual([1001, 1002]);
  });

  it("Given a job that has an estimate, when another estimate is created for it, then it answers 409 estimate_exists", async () => {
    const s = await shop();
    const { jobId } = await draft(s);

    const response = await create(s, s.owner, jobId);

    await refused(response, 409, "estimate_exists");
    expect(await countFor(s)).toBe(1);
  });

  it("Given a create with no lines, tax or validDays, when it saves, then lines is empty, taxBasisPoints 0, validDays 30 and totals 0", async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const response = await create(s, s.owner, jobId);

    expect(await answer(response, 201)).toMatchObject({
      lines: [],
      taxBasisPoints: 0,
      validDays: 30,
      note: null,
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it("Given an estimate, when getJobEstimate is called, then it answers its newest version; a job with no estimate answers 404", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s);
    const second = await answer(await revise(s, s.owner, estimate.id), 201);
    const bare = await newJob(s);

    const newest = await readForJob(s, s.owner, jobId);
    const none = await readForJob(s, s.owner, bare);

    expect(await answer(newest)).toEqual(second);
    await refused(none, 404, "not_found");
  });

  it("Given a version 2, when getEstimate is called with version 1's id, then it answers version 1 as it was, and version 2's previousVersionId is version 1's id", async () => {
    const s = await shop();
    const { estimate } = await sent(s);
    const second = await answer(await revise(s, s.owner, estimate.id), 201);
    await answer(await edit(s, s.owner, second.id, { taxBasisPoints: 0, note: "Cheaper" }));

    const response = await read(s, s.owner, estimate.id);

    expect(await answer(response)).toEqual(estimate);
    expect(second.previousVersionId).toBe(estimate.id);
  });

  it("Given lines saved in an order, when the estimate is read, then the lines come back in that order with totalCents = quantity x unitCents", async () => {
    const s = await shop();
    const lines = [
      { text: "Zeta", quantity: 3, unitCents: 100 },
      { text: "Alpha", quantity: 1, unitCents: 999 },
      { text: "Mid", quantity: 999, unitCents: 1 },
    ];
    const { estimate } = await draft(s, { lines });

    const response = await read(s, s.owner, estimate.id);

    expect((await answer(response)).lines).toEqual([
      { text: "Zeta", quantity: 3, unitCents: 100, totalCents: 300 },
      { text: "Alpha", quantity: 1, unitCents: 999, totalCents: 999 },
      { text: "Mid", quantity: 999, unitCents: 1, totalCents: 999 },
    ]);
  });

  it("Given any estimate answer, when it is read, then it has no customer email, phone or name", async () => {
    const s = await shop();
    const { jobId, estimate } = await draft(s);
    await assign(s, jobId);
    const [customer] = await db.admin<{ phone: string }[]>`
      select c.phone from customers.customers c join jobs.jobs j on j.customer_id = c.id
       where j.id = ${jobId}`;

    const response = await read(s, s.ann, estimate.id);

    await expectStatus(response, 200);
    const text = await response.clone().text();
    const body = (await response.json()) as { estimate: object };
    expect(Object.keys(body.estimate).sort()).toEqual(Object.keys(estimateSchema.shape).sort());
    expect(text).not.toContain("carla@example.com");
    expect(text).not.toContain("Carla Customer");
    expect(text).not.toContain(customer?.phone);
  });
});

describe("estimates: money", () => {
  const totalsOf = async (unitCents: number, taxBasisPoints: number) => {
    const s = await shop();
    const jobId = await newJob(s);
    const lines = [{ text: "Work", quantity: 1, unitCents }];
    return answer(await create(s, s.owner, jobId, { lines, taxBasisPoints }), 201);
  };

  it("Given a subtotal of 43400 and tax 825, when totals are worked out, then taxCents is 3581 (35.805 rounds half up)", async () => {
    const estimate = await totalsOf(43_400, 825);

    expect([estimate.taxCents, estimate.totalCents]).toEqual([3581, 46_981]);
  });

  it("Given a subtotal of 1000 and tax 825, when totals are worked out, then taxCents is 83 (82.5 rounds up); 1001 at 825 gives 83 (82.58)", async () => {
    const half = await totalsOf(1000, 825);
    const above = await totalsOf(1001, 825);

    expect([half.taxCents, above.taxCents]).toEqual([83, 83]);
  });

  it("Given tax 0, when totals are worked out, then taxCents is 0 and totalCents equals subtotalCents", async () => {
    const estimate = await totalsOf(12_345, 0);

    expect([estimate.taxCents, estimate.totalCents, estimate.subtotalCents]).toEqual([
      0, 12_345, 12_345,
    ]);
  });

  it("Given lines whose unit price is 0, when the estimate saves, then those lines total 0 and it saves", async () => {
    const s = await shop();

    const { estimate } = await draft(s, {
      lines: [{ text: "Free check", quantity: 5, unitCents: 0 }],
    });

    expect(estimate.lines).toEqual([
      { text: "Free check", quantity: 5, unitCents: 0, totalCents: 0 },
    ]);
    expect(estimate.totalCents).toBe(0);
  });

  it("Given a total with tax above MAX_QUOTED_PRICE_CENTS, when it is created or edited, then it answers 422 total_too_large and nothing is saved", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const atCap = [{ text: "Safe", quantity: 1, unitCents: MAX_QUOTED_PRICE_CENTS }];
    const made = await draft(s);

    const created = await create(s, s.owner, jobId, { lines: atCap, taxBasisPoints: 1 });
    const edited = await edit(s, s.owner, made.estimate.id, { lines: atCap });

    await refused(created, 422, "total_too_large");
    await refused(edited, 422, "total_too_large");
    expect(await countFor(s)).toBe(1);
    expect(await answer(await read(s, s.owner, made.estimate.id))).toEqual(made.estimate);
  });

  it("Given 51 lines, a bad quantity, price, tax, validDays, line text or note, when it is sent, then it answers 400 validation_failed", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const line = { text: "Rekey", quantity: 1, unitCents: 100 };
    const bad: object[] = [
      { lines: Array.from({ length: 51 }, () => line) },
      { lines: [{ ...line, quantity: 0 }] },
      { lines: [{ ...line, quantity: 1000 }] },
      { lines: [{ ...line, unitCents: -1 }] },
      { lines: [{ ...line, unitCents: MAX_CLOSE_CENTS + 1 }] },
      { lines: [{ ...line, unitCents: 1.5 }] },
      { taxBasisPoints: 10_001 },
      { validDays: 0 },
      { validDays: 366 },
      { lines: [{ ...line, text: "  " }] },
      { lines: [{ ...line, text: "a".repeat(201) }] },
      { lines: [{ ...line, text: "a\nb" }] },
      { note: "n".repeat(1001) },
    ];

    const answers = [];
    for (const body of bad) answers.push(await create(s, s.owner, jobId, body));

    for (const response of answers) await refused(response, 400, "validation_failed");
    expect(await countFor(s)).toBe(0);
  });
});

describe("estimates: edit a draft", () => {
  it("Given a draft, when the owner edits it with new lines, then every old line is replaced and the totals are worked out again", async () => {
    const s = await shop();
    const { estimate } = await draft(s);

    const response = await edit(s, s.owner, estimate.id, {
      lines: [{ text: "Deadbolt", quantity: 2, unitCents: 1000 }],
    });

    const after = await answer(response);
    expect(after.lines).toEqual([
      { text: "Deadbolt", quantity: 2, unitCents: 1000, totalCents: 2000 },
    ]);
    expect([after.subtotalCents, after.taxCents, after.totalCents]).toEqual([2000, 165, 2165]);
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(after);
  });

  it("Given a draft, when only the note or tax is edited, then the lines stay and the answer is the whole estimate", async () => {
    const s = await shop();
    const { estimate } = await draft(s);

    const noted = await answer(await edit(s, s.owner, estimate.id, { note: "Bring ladder" }));
    const taxed = await answer(await edit(s, s.owner, estimate.id, { taxBasisPoints: 0 }));

    expect(noted.lines).toEqual(estimate.lines);
    expect(noted).toMatchObject({ note: "Bring ladder", totalCents: 46_981 });
    expect(taxed.lines).toEqual(estimate.lines);
    expect(taxed).toMatchObject({ note: "Bring ladder", taxCents: 0, totalCents: 43_400 });
  });

  it("Given a draft with a note, when it is edited with an empty note, then the note is null", async () => {
    const s = await shop();
    const { estimate } = await draft(s, { note: "Call first" });

    const response = await edit(s, s.owner, estimate.id, { note: "" });

    expect((await answer(response)).note).toBeNull();
  });

  it("Given a sent, approved, declined, expired or replaced estimate, when it is edited, then it answers 409 estimate_frozen and nothing changes", async () => {
    const s = await shop();
    const stillSent = (await sent(s)).estimate;
    const approved = (await sent(s)).estimate;
    await decide(s, approved.id, "approved");
    const declined = (await sent(s)).estimate;
    await decide(s, declined.id, "declined");
    const expired = (await sent(s)).estimate;
    await expire(expired.id);
    const replaced = (await sent(s)).estimate;
    const next = await answer(await revise(s, s.owner, replaced.id), 201);
    await answer(await send(s, s.owner, next.id));

    for (const { id } of [stillSent, approved, declined, expired, replaced]) {
      const before = await answer(await read(s, s.owner, id));

      const response = await edit(s, s.owner, id, { note: "Changed", lines: [] });

      await refused(response, 409, "estimate_frozen");
      expect(await answer(await read(s, s.owner, id))).toEqual(before);
    }
  });
});

describe("estimates: send (frozen)", () => {
  it("Given a draft with lines on a job whose customer has an email, when it is sent, then it answers 200 with status sent, sentAt now and validUntil sentAt + validDays", async () => {
    const s = await shop();
    const { estimate } = await draft(s, { validDays: 10 });
    const before = Date.now();

    const response = await send(s, s.owner, estimate.id);

    const after = await answer(response);
    expect(after.status).toBe("sent");
    const sentAt = Date.parse(after.sentAt ?? "");
    expect(Math.abs(sentAt - before)).toBeLessThan(10_000);
    expect(Date.parse(after.validUntil ?? "") - sentAt).toBe(10 * 24 * 60 * 60 * 1000);
  });

  it("Given a send, when it commits, then one EstimateSent outbox row with the business and payload {estimateId} is written in the same transaction, and nothing is emailed by B332", async () => {
    const email = createFakeEmailSender();
    const app = db.app({ db: db.openDb(2), email });
    const s = await shop(app);
    const { estimate } = await draft(s);
    const events = () => db.admin`
      select business_id, payload from platform.outbox
       where name = 'EstimateSent' and business_id = ${s.businessId}`;
    const emailedBefore = email.sent.length;
    // The event cannot be written: the send must not stand on its own.
    await db.admin.unsafe(`
      create function platform.refuse_estimate_sent() returns trigger language plpgsql as
        $$ begin raise exception 'no event'; end $$;
      create trigger refuse_estimate_sent before insert on platform.outbox for each row
        when (new.name = 'EstimateSent') execute function platform.refuse_estimate_sent();`);
    const failed = await send(s, s.owner, estimate.id);
    await db.admin.unsafe(`
      drop trigger refuse_estimate_sent on platform.outbox;
      drop function platform.refuse_estimate_sent();`);
    const stayed = await answer(await read(s, s.owner, estimate.id));

    const response = await send(s, s.owner, estimate.id);
    await app.outbox.deliverDue();

    expect(failed.status).toBe(500);
    expect(stayed.status).toBe("draft");
    await expectStatus(response, 200);
    expect([...(await events())]).toEqual([
      { business_id: s.businessId, payload: { estimateId: estimate.id } },
    ]);
    expect(email.sent).toHaveLength(emailedBefore);
  });

  it("Given a draft with no lines, when it is sent, then it answers 422 no_lines and it stays a draft", async () => {
    const s = await shop();
    const { estimate } = await draft(s, { lines: [] });

    const response = await send(s, s.owner, estimate.id);

    await refused(response, 422, "no_lines");
    expect((await answer(await read(s, s.owner, estimate.id))).status).toBe("draft");
  });

  it("Given a job whose customer has no email, when the estimate is sent, then it answers 422 no_customer_email and it stays a draft", async () => {
    const s = await shop();
    const jobId = await newJob(s, { email: null });
    const estimate = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);

    const response = await send(s, s.owner, estimate.id);

    await refused(response, 422, "no_customer_email");
    expect((await answer(await read(s, s.owner, estimate.id))).status).toBe("draft");
  });

  it("Given a sent estimate, when it is sent again with a new key, then it answers 409 estimate_frozen; with the same Idempotency-Key it answers the first answer", async () => {
    const s = await shop();
    const { estimate } = await draft(s);
    const key = randomUUID();
    const first = await answer(await send(s, s.owner, estimate.id, key));

    const newKey = await send(s, s.owner, estimate.id);
    const sameKey = await send(s, s.owner, estimate.id, key);

    await refused(newKey, 409, "estimate_frozen");
    expect(await answer(sameKey)).toEqual(first);
  });

  it("Given a sent estimate past validUntil, when it is read, then its status is expired (nothing stored changes)", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s);
    await expire(estimate.id);

    const byId = await read(s, s.owner, estimate.id);
    const byJob = await readForJob(s, s.owner, jobId);

    expect((await answer(byId)).status).toBe("expired");
    expect((await answer(byJob)).status).toBe("expired");
    const [row] = await db.admin`select status from jobs.estimates where id = ${estimate.id}`;
    expect(row?.status).toBe("sent");
  });
});

describe("estimates: revise (new version)", () => {
  it("Given a sent estimate, when it is revised, then it answers 201 with a draft of the same number, version 2, previousVersionId the sent one, and a copy of its lines, rate, note and valid days; the sent one stays sent", async () => {
    const s = await shop();
    const { estimate } = await sent(s, { note: "Parts in stock", validDays: 14 });

    const response = await revise(s, s.owner, estimate.id);

    const next = await answer(response, 201);
    expect(next.id).not.toBe(estimate.id);
    expect(next).toMatchObject({
      status: "draft",
      number: estimate.number,
      version: 2,
      previousVersionId: estimate.id,
      lines: estimate.lines,
      taxBasisPoints: 825,
      note: "Parts in stock",
      validDays: 14,
      totalCents: 46_981,
      sentAt: null,
      validUntil: null,
    });
    expect((await answer(await read(s, s.owner, estimate.id))).status).toBe("sent");
  });

  it("Given a declined or an expired estimate, when it is revised, then a new draft version is made", async () => {
    const s = await shop();
    const declined = (await sent(s)).estimate;
    await decide(s, declined.id, "declined");
    const expired = (await sent(s)).estimate;
    await expire(expired.id);

    const answers = [await revise(s, s.owner, declined.id), await revise(s, s.owner, expired.id)];

    for (const response of answers) {
      expect(await answer(response, 201)).toMatchObject({ status: "draft", version: 2 });
    }
  });

  it("Given a version 2 draft, when it is sent, then version 1 becomes replaced and version 2 is sent", async () => {
    const s = await shop();
    const { estimate } = await sent(s);
    const next = await answer(await revise(s, s.owner, estimate.id), 201);

    const response = await send(s, s.owner, next.id);

    expect((await answer(response)).status).toBe("sent");
    expect((await answer(await read(s, s.owner, estimate.id))).status).toBe("replaced");
  });

  it("Given a draft, when it is revised, then it answers 409 estimate_draft", async () => {
    const s = await shop();
    const { estimate } = await draft(s);

    const response = await revise(s, s.owner, estimate.id);

    await refused(response, 409, "estimate_draft");
  });

  it("Given an approved estimate, when it is revised, then it answers 409 estimate_approved", async () => {
    const s = await shop();
    const { estimate } = await sent(s);
    await decide(s, estimate.id, "approved");

    const response = await revise(s, s.owner, estimate.id);

    await refused(response, 409, "estimate_approved");
  });

  it("Given version 1 approved while a version 2 draft exists, when version 2 is sent, edited or revised, then it answers 409 estimate_approved and the job's quoted price stays version 1's total", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s);
    const next = await answer(await revise(s, s.owner, estimate.id), 201);
    await decide(s, estimate.id, "approved");

    await refused(await send(s, s.owner, next.id), 409, "estimate_approved");
    await refused(await edit(s, s.owner, next.id, { lines: [] }), 409, "estimate_approved");
    await refused(await revise(s, s.owner, next.id), 409, "estimate_approved");
    expect((await answer(await read(s, s.owner, next.id))).status).toBe("draft");
    const [job] = await db.admin`select quoted_price_cents from jobs.jobs where id = ${jobId}`;
    expect(job?.quoted_price_cents).toBe(estimate.totalCents);
  });

  it("Given version 1 when version 2 exists, when version 1 is revised, then it answers 409 not_newest", async () => {
    const s = await shop();
    const { estimate } = await sent(s);
    await answer(await revise(s, s.owner, estimate.id), 201);

    const response = await revise(s, s.owner, estimate.id);

    await refused(response, 409, "not_newest");
    expect(await countFor(s)).toBe(2);
  });
});

describe("estimates: jobs it may price", () => {
  it("Given a done, canceled or deleted job, when an estimate is created, edited, sent or revised on it, then it answers 409 job_closed (deleted: 404 not_found)", async () => {
    const s = await shop();
    const cases = [
      { end: "done", status: 409, code: "job_closed" },
      { end: "canceled", status: 409, code: "job_closed" },
      { end: "deleted", status: 404, code: "not_found" },
    ] as const;

    for (const { end, status, code } of cases) {
      const drafted = await draft(s);
      const mailed = await sent(s);
      const bare = await newJob(s);
      for (const jobId of [drafted.jobId, mailed.jobId, bare]) await endJob(s, jobId, end);

      const answers = [
        await create(s, s.owner, bare),
        await edit(s, s.owner, drafted.estimate.id, { note: "Late" }),
        await send(s, s.owner, drafted.estimate.id),
        await revise(s, s.owner, mailed.estimate.id),
      ];

      for (const response of answers) await refused(response, status, code);
    }
  });
});

/** All six estimate routes, on one job and one of its estimates. */
const everyRoute = async (s: Shop, who: Person, jobId: string, estimateId: string) => [
  await create(s, who, jobId),
  await readForJob(s, who, jobId),
  await read(s, who, estimateId),
  await edit(s, who, estimateId, { note: "x" }),
  await send(s, who, estimateId),
  await revise(s, who, estimateId),
];

describe("estimates: permissions", () => {
  it("Given a tech assigned to the job, when they create, read, edit, send and revise its estimate, then it works", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await assign(s, jobId);

    const made = await answer(await create(s, s.ann, jobId, { lines: exampleLines }), 201);
    const byJob = await answer(await readForJob(s, s.ann, jobId));
    const byId = await answer(await read(s, s.ann, made.id));
    const edited = await answer(await edit(s, s.ann, made.id, { note: "Tomorrow" }));
    const mailed = await answer(await send(s, s.ann, made.id));
    const next = await answer(await revise(s, s.ann, made.id), 201);

    expect([byJob.id, byId.id]).toEqual([made.id, made.id]);
    expect(edited.note).toBe("Tomorrow");
    expect(mailed.status).toBe("sent");
    expect(next.version).toBe(2);
  });

  it("Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech reads its estimate, then the note is null; inside the window and for the owner it shows", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s, { note: "Gate code 1234" });
    await endJob(s, jobId, "done");

    const inside = await answer(await read(s, s.ann, estimate.id));
    await db.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        update jobs.jobs set closed_at = now() - make_interval(hours => ${TECH_CONTACT_HOURS} + 1)
         where id = ${jobId}`;
    });
    const late = await answer(await read(s, s.ann, estimate.id));
    const lateByJob = await answer(await readForJob(s, s.ann, jobId));
    const owner = await answer(await read(s, s.owner, estimate.id));

    expect([inside.note, late.note, lateByJob.note, owner.note]).toEqual([
      "Gate code 1234",
      null,
      null,
      "Gate code 1234",
    ]);
    expect(late.lines).toEqual(owner.lines);
  });

  it("Given a tech not assigned to the job, when they create or read its estimate or any version of it, then they get 404", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s);
    const next = await answer(await revise(s, s.owner, estimate.id), 201);
    const bare = await newJob(s);

    const answers = [
      await create(s, s.ann, bare),
      await readForJob(s, s.ann, jobId),
      await read(s, s.ann, estimate.id),
      await read(s, s.ann, next.id),
    ];

    for (const response of answers) await refused(response, 404, "not_found");
  });

  it("Given a person whose role lacks job.close, when they call any estimate route, then they get 403 permission_denied", async () => {
    const s = await shop();
    const { jobId, estimate } = await draft(s);
    await assign(s, jobId);
    await db.admin`
      delete from identity.role_permissions p using identity.memberships m
       where m.user_id = ${s.ann.userId} and m.business_id = ${s.businessId}
         and p.role_id = m.role_id and p.permission_key = 'job.close'`;
    const ann = { ...s.ann, bearer: (await db.tokenFor(s.ann.userId)).bearer };

    const answers = await everyRoute(s, ann, jobId, estimate.id);

    for (const response of answers) await refused(response, 403, "permission_denied");
  });

  it("Given an owner of business A, when they call an estimate route with business B's estimate or job, then they get 404", async () => {
    const a = await shop();
    const b = await shop();
    const { jobId, estimate } = await draft(b);

    const answers = await everyRoute(a, a.owner, jobId, estimate.id);

    for (const response of answers) await refused(response, 404, "not_found");
    expect(await answer(await read(b, b.owner, estimate.id))).toEqual(estimate);
  });

  it("Given a tech removed from the business after their token was issued, when they call an estimate route, then they get 404", async () => {
    const s = await shop();
    const { jobId, estimate } = await draft(s);
    await assign(s, jobId);
    await answer(await read(s, s.ann, estimate.id));
    await db.admin`
      update identity.memberships set active = false
       where user_id = ${s.ann.userId} and business_id = ${s.businessId}`;

    const answers = await everyRoute(s, s.ann, jobId, estimate.id);

    for (const response of answers) await refused(response, 404, "not_found");
  });
});
