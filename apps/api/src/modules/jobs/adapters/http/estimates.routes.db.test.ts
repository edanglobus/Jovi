// Spec: agent-os/specs/2026-12-22-1400-estimates. Route tests on a real database: the money,
// numbers and frozen copy live in SQL, so a fake repo would only test itself.
// Decided by hand (B385): agent-os/specs/2026-12-22-2100-estimate-by-hand
// What the person saw (B417): agent-os/specs/2026-12-23-0003-estimate-seen-version
// An edit and a send check it too (B486): agent-os/specs/2026-12-23-0320-estimate-changed-check
// Resend (B532): agent-os/specs/2026-12-23-2155-estimate-email-failed. What it emails is in messaging's estimate.page.db.test.ts
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  type Estimate,
  estimateSchema,
  MAX_CLOSE_CENTS,
  MAX_QUOTED_PRICE_CENTS,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { inOrderAtJobRow, startTestDb, type TestDb } from "../../../../platform/testing";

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
  // One shared pool: a pool per person runs Postgres out of connections (100) in this long file.
  return { userId, bearer, app: app ?? db.app() };
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

/** An owner and one tech (Ann) who joined by invite. Sending needs the postal address (B333). */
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
  await db.admin`
    update identity.businesses
       set address_street = '100 Congress Ave', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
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
const resend = (s: Shop, who: Person, id: string) =>
  call(who, "POST", `/v1/estimates/${id}/resend`, { businessId: s.businessId }, randomUUID());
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

  it("Given a send, when it commits, then one EstimateSent outbox row with the business and payload {estimateId, emailId} is written in the same transaction, and it is emailed once (B333)", async () => {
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
      {
        business_id: s.businessId,
        // B532: which email it is, for the mark when it fails.
        payload: { estimateId: estimate.id, emailId: expect.any(String) },
      },
    ]);
    expect(email.sent).toHaveLength(emailedBefore + 1);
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

  it("Given version 1 approved while a version 2 draft exists, when version 2 is sent, edited or revised, then it answers 409 estimate_approved and the job's quoted price stays version 1's subtotal", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s);
    const next = await answer(await revise(s, s.owner, estimate.id), 201);
    await decide(s, estimate.id, "approved");

    await refused(await send(s, s.owner, next.id), 409, "estimate_approved");
    await refused(await edit(s, s.owner, next.id, { lines: [] }), 409, "estimate_approved");
    await refused(await revise(s, s.owner, next.id), 409, "estimate_approved");
    expect((await answer(await read(s, s.owner, next.id))).status).toBe("draft");
    const [job] = await db.admin`select quoted_price_cents from jobs.jobs where id = ${jobId}`;
    expect(job?.quoted_price_cents).toBe(estimate.subtotalCents);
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

/** All seven estimate routes, on one job and one of its estimates. */
const everyRoute = async (s: Shop, who: Person, jobId: string, estimateId: string) => [
  await create(s, who, jobId),
  await readForJob(s, who, jobId),
  await read(s, who, estimateId),
  await edit(s, who, estimateId, { note: "x" }),
  await send(s, who, estimateId),
  await revise(s, who, estimateId),
  await resend(s, who, estimateId),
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

  it("Given a tech's job just closed, when the tech reads its estimate, then the note is null and the lines and totals are there; for the owner the note is there", async () => {
    const s = await shop();
    const { jobId, estimate } = await sent(s, { note: "Gate code 1234" });
    await endJob(s, jobId, "done");

    const byId = await answer(await read(s, s.ann, estimate.id));
    const byJob = await answer(await readForJob(s, s.ann, jobId));
    const owner = await answer(await read(s, s.owner, estimate.id));

    expect([byId.note, byJob.note, owner.note]).toEqual([null, null, "Gate code 1234"]);
    expect(byId.lines).toEqual(owner.lines);
    expect(byId.totalCents).toBe(owner.totalCents);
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

// B532
describe("estimates: resend refusals", () => {
  const newVersion = async (s: Shop, id: string) => answer(await revise(s, s.owner, id), 201);
  const approve = async (s: Shop, id: string) => answer(await byHand(s, s.owner, id));

  type Made = { jobId: string; id: string };
  const decided = (decision: "approved" | "declined") => async (s: Shop, made: Made) => {
    await decide(s, made.id, decision);
  };
  const ended = (end: "done" | "canceled") => (s: Shop, made: Made) => endJob(s, made.jobId, end);
  /** What happened to a sent estimate; answers the id to resend when it is another one. */
  const cases: [string, string, (s: Shop, made: Made) => Promise<unknown>][] = [
    ["a draft", "estimate_draft", async (s) => (await draft(s)).estimate.id],
    [
      "a replaced one",
      "estimate_replaced",
      async (s, { id }) => {
        await answer(await send(s, s.owner, (await newVersion(s, id)).id));
      },
    ],
    ["an approved one", "already_decided", decided("approved")],
    ["a declined one", "already_decided", decided("declined")],
    ["an expired one", "estimate_expired", (_s, { id }) => expire(id)],
    [
      "a draft whose version before is approved",
      "already_decided",
      async (s, { id }) => {
        const next = await newVersion(s, id);
        await decide(s, id, "approved");
        return next.id;
      },
    ],
    [
      "one whose later version is approved",
      "already_decided",
      async (s, { id }) => {
        await approve(s, (await newVersion(s, id)).id);
      },
    ],
    ["one on a done job", "job_closed", ended("done")],
    ["one on a canceled job", "job_closed", ended("canceled")],
  ];
  /** Every estimate, job price and event of the business. */
  const allOf = async (s: Shop) => [
    [
      ...(await db.admin`select * from jobs.estimates where business_id = ${s.businessId} order by id`),
    ],
    [
      ...(await db.admin`select id, quoted_price_cents from jobs.jobs where business_id = ${s.businessId} order by id`),
    ],
    [
      ...(await db.admin`select id, name from platform.outbox where business_id = ${s.businessId} order by id`),
    ],
  ];

  it.each(cases)(
    "Given a draft, replaced, approved, declined or expired estimate, one with another version approved, or a closed job (%s), when it is resent, then 409 with its own code (%s) and no email",
    async (_which, code, happens) => {
      const s = await shop();
      const { jobId, estimate } = await sent(s);
      const other = await happens(s, { jobId, id: estimate.id });
      const id = typeof other === "string" ? other : estimate.id;
      // Another address than they went to: an open one would be emailed again.
      await db.admin`
        update customers.customers set email = 'corrected@example.com'
         where business_id = ${s.businessId}`;
      const before = await allOf(s);

      const response = await resend(s, s.owner, id);

      await refused(response, 409, code);
      expect(await allOf(s)).toEqual(before);
    },
  );

  it("Given a tech with the job given to them, when the email was corrected, then they read the mark and may resend; another tech gets 404", async () => {
    const s = await shop();
    const mine = await sent(s);
    const other = await sent(s);
    await assign(s, mine.jobId);
    await db.admin`
      update customers.customers set email = 'corrected@example.com'
       where business_id = ${s.businessId}`;

    const before = await answer(await read(s, s.ann, mine.estimate.id));
    const resent = await answer(await resend(s, s.ann, mine.estimate.id));

    expect([before.emailChanged, resent.emailChanged]).toEqual([true, false]);
    await refused(await resend(s, s.ann, other.estimate.id), 404, "not_found");
    expect((await answer(await read(s, s.owner, other.estimate.id))).emailChanged).toBe(true);
  });
});

/** The owner marks it by hand; the total is the example lines' with tax 825 unless given. */
const byHand = (s: Shop, who: Person, id: string, body: object = {}, key: string = randomUUID()) =>
  call(
    who,
    "POST",
    `/v1/estimates/${id}/decide`,
    {
      businessId: s.businessId,
      decision: "approved",
      how: "phone",
      totalCents: 46_981,
      ...body,
    },
    key,
  );

const quotedPrice = async (jobId: string) => {
  const [job] = await db.admin<{ quoted_price_cents: number | null }[]>`
    select quoted_price_cents from jobs.jobs where id = ${jobId}`;
  return job?.quoted_price_cents;
};

/** The estimate events of the business, oldest first. */
const estimateEvents = async (s: Shop, name = "EstimateDecided") => [
  ...(await db.admin`
    select business_id, payload from platform.outbox
     where name = ${name} and business_id = ${s.businessId} order by occurred_at, id`),
];

/** All a refused decision must leave alone: every version, the job's price, the events. */
const stateOf = async (s: Shop, jobId: string) => ({
  versions: [
    ...(await db.admin`select * from jobs.estimates where job_id = ${jobId} order by version`),
  ],
  quotedPriceCents: await quotedPrice(jobId),
  events: await estimateEvents(s),
});

/** A draft with the example lines on a job quoted at 30000, whose customer has no email. */
async function phoneDraft(s: Shop) {
  const jobId = await newJob(s, { email: null, quotedPriceCents: 30_000 });
  const estimate = await answer(
    await create(s, s.owner, jobId, { lines: exampleLines, taxBasisPoints: 825 }),
    201,
  );
  return { jobId, estimate };
}

/** Sent on a job quoted at 30000. */
async function quotedSent(s: Shop) {
  const jobId = await newJob(s, { quotedPriceCents: 30_000 });
  const made = await answer(
    await create(s, s.owner, jobId, { lines: exampleLines, taxBasisPoints: 825 }),
    201,
  );
  return { jobId, estimate: await answer(await send(s, s.owner, made.id)) };
}

/** Version 1 sent and a version 2 draft with the same total. */
async function twoVersions(s: Shop) {
  const { jobId, estimate: first } = await quotedSent(s);
  const second = await answer(await revise(s, s.owner, first.id), 201);
  return { jobId, first, second };
}

const expectNow = (time: string | null) =>
  expect(Math.abs(Date.parse(time ?? "") - Date.now())).toBeLessThan(10_000);

const decisions = ["approved", "declined"] as const;

describe("estimates by hand: approve and decline", () => {
  it("Given a sent estimate of total 46981 on a job with quoted price 30000, when the owner approves it by hand with how phone, then it answers 200 with status approved, decidedAt now, decidedHow phone, decidedBy the owner, and the job's quoted price is 43400, before tax (B718)", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);

    const response = await byHand(s, s.owner, estimate.id, { how: "phone" });

    const after = await answer(response);
    expect(after).toMatchObject({
      id: estimate.id,
      status: "approved",
      totalCents: 46_981,
      decidedHow: "phone",
      decidedBy: s.owner.userId,
      sentAt: estimate.sentAt,
    });
    expectNow(after.decidedAt);
    expect(await quotedPrice(jobId)).toBe(43_400);
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(after);
  });

  it("Given a sent estimate, when the owner declines it by hand with how in_person, then it is declined with decidedAt, decidedHow in_person and decidedBy, and the job's quoted price does not change", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);

    const response = await byHand(s, s.owner, estimate.id, {
      decision: "declined",
      how: "in_person",
    });

    const after = await answer(response);
    expect(after).toMatchObject({
      status: "declined",
      decidedHow: "in_person",
      decidedBy: s.owner.userId,
    });
    expectNow(after.decidedAt);
    expect(await quotedPrice(jobId)).toBe(30_000);
  });

  it("Given a draft with lines on a job whose customer has no email, when the owner approves it by hand, then it is approved, sentAt and validUntil are null, and the job's quoted price is its subtotal (B718)", async () => {
    const s = await shop();
    const { jobId, estimate } = await phoneDraft(s);

    const response = await byHand(s, s.owner, estimate.id);

    expect(await answer(response)).toMatchObject({
      status: "approved",
      sentAt: null,
      validUntil: null,
      lines: estimate.lines,
    });
    expect(await quotedPrice(jobId)).toBe(43_400);
  });

  it("Given a draft with lines, when the owner declines it by hand, then it is declined with sentAt null, and it can be revised into a new draft", async () => {
    const s = await shop();
    const { estimate } = await phoneDraft(s);

    const response = await byHand(s, s.owner, estimate.id, { decision: "declined" });

    expect(await answer(response)).toMatchObject({ status: "declined", sentAt: null });
    expect(await answer(await revise(s, s.owner, estimate.id), 201)).toMatchObject({
      status: "draft",
      version: 2,
      previousVersionId: estimate.id,
      lines: estimate.lines,
      decidedAt: null,
      decidedHow: null,
      decidedBy: null,
    });
  });

  it("Given a draft with no lines, when the owner approves or declines it by hand, then it answers 422 no_lines and it stays a draft", async () => {
    const s = await shop();
    const { jobId, estimate } = await draft(s, { lines: [] });
    const before = await stateOf(s, jobId);

    for (const decision of decisions) {
      const response = await byHand(s, s.owner, estimate.id, { decision, totalCents: 0 });

      await refused(response, 422, "no_lines");
      expect(await stateOf(s, jobId)).toEqual(before);
    }
    expect(estimate.status).toBe("draft");
  });

  it("Given an estimate past validUntil, when the owner approves it by hand, then it is approved and the job's quoted price is its subtotal (B718)", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);
    await expire(estimate.id);

    const response = await byHand(s, s.owner, estimate.id);

    expect((await answer(response)).status).toBe("approved");
    expect(await quotedPrice(jobId)).toBe(43_400);
  });

  it("Given a replaced estimate, when the owner approves it by hand, then it answers 409 estimate_replaced and nothing changes", async () => {
    const s = await shop();
    const { jobId, first, second } = await twoVersions(s);
    await answer(await send(s, s.owner, second.id));
    const before = await stateOf(s, jobId);

    const response = await byHand(s, s.owner, first.id);

    await refused(response, 409, "estimate_replaced");
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given version 1 sent and a version 2 draft, when the owner approves or declines version 2 by hand, then version 1 becomes replaced", async () => {
    const s = await shop();

    for (const decision of decisions) {
      const { first, second } = await twoVersions(s);

      const response = await byHand(s, s.owner, second.id, { decision });

      expect((await answer(response)).status).toBe(decision);
      expect((await answer(await read(s, s.owner, first.id))).status).toBe("replaced");
    }
  });

  it("Given a done or canceled job, when the owner decides its estimate by hand, then it answers 409 job_closed and nothing changes; a deleted job answers 404", async () => {
    const s = await shop();
    const cases = [
      { end: "done", status: 409, code: "job_closed" },
      { end: "canceled", status: 409, code: "job_closed" },
      { end: "deleted", status: 404, code: "not_found" },
    ] as const;

    for (const { end, status, code } of cases) {
      for (const made of [await phoneDraft(s), await quotedSent(s)]) {
        await endJob(s, made.jobId, end);
        const before = await stateOf(s, made.jobId);

        for (const decision of decisions) {
          const response = await byHand(s, s.owner, made.estimate.id, { decision });

          await refused(response, status, code);
          expect(await stateOf(s, made.jobId)).toEqual(before);
        }
      }
    }
  });

  it("Given a draft whose total changed after the owner opened it, when the owner approves it with the old totalCents, then it answers 409 total_changed and nothing changes", async () => {
    const s = await shop();
    const { jobId, estimate } = await phoneDraft(s);
    await assign(s, jobId);
    await answer(await edit(s, s.ann, estimate.id, { taxBasisPoints: 0 }));
    const before = await stateOf(s, jobId);

    const response = await byHand(s, s.owner, estimate.id, { totalCents: estimate.totalCents });

    await refused(response, 409, "total_changed");
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given a how or a decision outside the lists, or no totalCents, when it is sent, then it answers 400 validation_failed", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);
    const before = await stateOf(s, jobId);
    const bad: object[] = [
      { how: "email_link" },
      { how: "fax" },
      { how: undefined },
      { decision: "replaced" },
      { decision: undefined },
      { totalCents: undefined },
    ];

    for (const body of bad) {
      const response = await byHand(s, s.owner, estimate.id, body);

      await refused(response, 400, "validation_failed");
    }
    expect(await stateOf(s, jobId)).toEqual(before);
  });
});

describe("estimates by hand: decided once", () => {
  it("Given an estimate approved by hand, when the owner approves it again with a new key and another how, then it answers 200 with the first decidedAt, decidedHow and decidedBy, and no second event is written", async () => {
    const s = await shop();
    const { estimate } = await quotedSent(s);
    const first = await answer(await byHand(s, s.owner, estimate.id, { how: "phone" }));

    const again = await byHand(s, s.owner, estimate.id, { how: "message" });

    expect(await answer(again)).toEqual(first);
    expect(first).toMatchObject({ decidedHow: "phone", decidedBy: s.owner.userId });
    expect(await estimateEvents(s)).toHaveLength(1);
  });

  it("Given an estimate the customer approved by the email link, when the owner approves it by hand, then it answers 200 with decidedHow email_link and decidedBy null", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);
    await decide(s, estimate.id, "approved");
    const before = await stateOf(s, jobId);

    const response = await byHand(s, s.owner, estimate.id);

    expect(await answer(response)).toMatchObject({
      status: "approved",
      decidedHow: "email_link",
      decidedBy: null,
    });
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given an approved estimate, when the owner declines it by hand, or a declined one is approved by hand, then it answers 409 already_decided and nothing changes", async () => {
    const s = await shop();
    const cases = [
      { first: "approved", second: "declined" },
      { first: "declined", second: "approved" },
    ];

    for (const { first, second } of cases) {
      const { jobId, estimate } = await quotedSent(s);
      await answer(await byHand(s, s.owner, estimate.id, { decision: first }));
      const before = await stateOf(s, jobId);

      const response = await byHand(s, s.owner, estimate.id, { decision: second });

      await refused(response, 409, "already_decided");
      expect(await stateOf(s, jobId)).toEqual(before);
    }
  });

  it("Given version 1 approved while a version 2 draft exists, when the owner decides version 2 by hand, then it answers 409 already_decided and the quoted price stays version 1's subtotal", async () => {
    const s = await shop();
    const { jobId, first, second } = await twoVersions(s);
    const cheaper = await answer(await edit(s, s.owner, second.id, { taxBasisPoints: 0 }));
    await decide(s, first.id, "approved");
    const before = await stateOf(s, jobId);

    for (const decision of decisions) {
      const response = await byHand(s, s.owner, second.id, {
        decision,
        totalCents: cheaper.totalCents,
      });

      await refused(response, 409, "already_decided");
    }
    expect(await stateOf(s, jobId)).toEqual(before);
    expect(before.quotedPriceCents).toBe(first.subtotalCents);
  });

  it("Given a decide by hand, when it comes again with the same Idempotency-Key, then it answers the first answer; the same key with another body answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const { estimate } = await quotedSent(s);
    const key = randomUUID();
    const first = await answer(await byHand(s, s.owner, estimate.id, {}, key));

    const same = await byHand(s, s.owner, estimate.id, {}, key);
    const otherBody = await byHand(s, s.owner, estimate.id, { how: "message" }, key);

    expect(await answer(same)).toEqual(first);
    await refused(otherBody, 409, "idempotency_key_reused");
    expect(await estimateEvents(s)).toHaveLength(1);
  });

  it("Given an approve by hand and a decline by the link at the same moment, when both run, then one is saved, the other answers already_decided, and one event is written", async () => {
    const s = await shop();
    const linkDb = db.openDb(1);
    // The approve page's call (no route yet, B333), as the API role with no caller.
    const declineByLink = async (estimateId: string) => {
      const [row] = await linkDb.asSystem((query) =>
        query<{ outcome: string }>(
          "select jobs.decide_estimate($1, $2, 'declined') ->> 'outcome' as outcome",
          [s.businessId, estimateId],
        ),
      );
      return Response.json(row);
    };
    const outcomeOf = async (response?: Response) =>
      ((await (response as Response).json()) as { outcome: string }).outcome;
    const handWins = await quotedSent(s);
    const linkWins = await quotedSent(s);

    const [hand, lateLink] = await inOrderAtJobRow(db.admin, handWins.jobId, [
      () => byHand(s, s.owner, handWins.estimate.id),
      () => declineByLink(handWins.estimate.id),
    ]);
    const [link, lateHand] = await inOrderAtJobRow(db.admin, linkWins.jobId, [
      () => declineByLink(linkWins.estimate.id),
      () => byHand(s, s.owner, linkWins.estimate.id),
    ]);

    expect((await answer(hand as Response)).status).toBe("approved");
    expect(await outcomeOf(lateLink)).toBe("already_decided");
    expect(await outcomeOf(link)).toBe("decided");
    await refused(lateHand as Response, 409, "already_decided");
    expect((await estimateEvents(s)).map((event) => event.payload)).toEqual([
      { estimateId: handWins.estimate.id, decision: "approved" },
      { estimateId: linkWins.estimate.id, decision: "declined" },
    ]);
    expect(await quotedPrice(handWins.jobId)).toBe(43_400);
    expect(await quotedPrice(linkWins.jobId)).toBe(30_000);
  });
});

describe("estimates by hand: frozen after", () => {
  it("Given a draft approved by hand, when it is edited, sent or revised, then it answers 409 (estimate_frozen, estimate_frozen, estimate_approved) and nothing changes", async () => {
    const s = await shop();
    const { jobId, estimate } = await draft(s);
    await answer(await byHand(s, s.owner, estimate.id));
    const before = await stateOf(s, jobId);

    const edited = await edit(s, s.owner, estimate.id, { note: "Changed", lines: [] });
    const mailed = await send(s, s.owner, estimate.id);
    const next = await revise(s, s.owner, estimate.id);

    await refused(edited, 409, "estimate_frozen");
    await refused(mailed, 409, "estimate_frozen");
    await refused(next, 409, "estimate_approved");
    expect(await stateOf(s, jobId)).toEqual(before);
  });
});

describe("estimates by hand: event and records", () => {
  it("Given an approve or a decline by hand, when it commits, then one EstimateDecided outbox row with payload exactly {estimateId, decision} is written in the same transaction, and no EstimateSent", async () => {
    const s = await shop();
    // The event cannot be written: the decision must not stand on its own.
    const broken = await phoneDraft(s);
    const before = await stateOf(s, broken.jobId);
    await db.admin.unsafe(`
      create function platform.refuse_estimate_decided() returns trigger language plpgsql as
        $$ begin raise exception 'no event'; end $$;
      create trigger refuse_estimate_decided before insert on platform.outbox for each row
        when (new.name = 'EstimateDecided') execute function platform.refuse_estimate_decided();`);
    const failed = await byHand(s, s.owner, broken.estimate.id);
    await db.admin.unsafe(`
      drop trigger refuse_estimate_decided on platform.outbox;
      drop function platform.refuse_estimate_decided();`);
    const afterFailed = await stateOf(s, broken.jobId);

    for (const decision of decisions) {
      const { estimate } = await phoneDraft(s);
      const eventsBefore = await estimateEvents(s);

      await answer(await byHand(s, s.owner, estimate.id, { decision }));

      expect((await estimateEvents(s)).slice(eventsBefore.length)).toEqual([
        { business_id: s.businessId, payload: { estimateId: estimate.id, decision } },
      ]);
    }
    expect(failed.status).toBe(500);
    expect(afterFailed).toEqual(before);
    expect(await estimateEvents(s, "EstimateSent")).toEqual([]);
  });

  it("Given an undecided estimate, when any estimate route answers it, then decidedHow and decidedBy are null", async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const made = await answer(await create(s, s.owner, jobId, { lines: exampleLines }), 201);
    const answers = [
      made,
      await answer(await edit(s, s.owner, made.id, { note: "Tomorrow" })),
      await answer(await readForJob(s, s.owner, jobId)),
      await answer(await send(s, s.owner, made.id)),
      await answer(await read(s, s.owner, made.id)),
      await answer(await revise(s, s.owner, made.id), 201),
    ];

    for (const estimate of answers) {
      expect(estimate).toMatchObject({ decidedAt: null, decidedHow: null, decidedBy: null });
    }
  });

  it("Given a send answer stored before this change, when the same Idempotency-Key comes again, then it answers the first answer with decidedHow and decidedBy null", async () => {
    const s = await shop();
    const { estimate } = await draft(s);
    const key = randomUUID();
    const first = await answer(await send(s, s.owner, estimate.id, key));
    await db.admin`
      update platform.idempotency_keys
         set answer = answer #- '{estimate,decidedHow}' #- '{estimate,decidedBy}'
       where business_id = ${s.businessId} and key = ${key}`;

    const again = await send(s, s.owner, estimate.id, key);

    expect(await answer(again)).toEqual({ ...first, decidedHow: null, decidedBy: null });
  });
});

describe("estimates by hand: permissions", () => {
  /** Gives Ann's role exactly these keys of the two, and her a token that says so. */
  async function annWithOnly(s: Shop, key: "job.view_all" | "job.close"): Promise<Person> {
    await db.admin`
      delete from identity.role_permissions p using identity.memberships m
       where m.user_id = ${s.ann.userId} and m.business_id = ${s.businessId}
         and p.role_id = m.role_id and p.permission_key in ('job.view_all', 'job.close')`;
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      select m.business_id, m.role_id, ${key} from identity.memberships m
       where m.user_id = ${s.ann.userId} and m.business_id = ${s.businessId}`;
    return { ...s.ann, bearer: (await db.tokenFor(s.ann.userId)).bearer };
  }

  it("Given a tech assigned to the job, when they decide its estimate by hand, then they get 403 permission_denied and nothing changes", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);
    await assign(s, jobId);
    const before = await stateOf(s, jobId);

    for (const decision of decisions) {
      const response = await byHand(s, s.ann, estimate.id, { decision });

      await refused(response, 403, "permission_denied");
    }
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given a person whose role has only one of job.view_all and job.close, when they decide an estimate by hand, then they get 403 and nothing changes", async () => {
    const s = await shop();
    const { jobId, estimate } = await quotedSent(s);
    await assign(s, jobId);
    const before = await stateOf(s, jobId);

    for (const key of ["job.view_all", "job.close"] as const) {
      const ann = await annWithOnly(s, key);

      const response = await byHand(s, ann, estimate.id);

      await refused(response, 403, "permission_denied");
    }
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given an owner whose rights were taken away after their token was issued, when they decide an estimate by hand, then the database refuses it: 403 as a member without the rights, 404 when removed", async () => {
    for (const lost of ["job.view_all", "job.close"]) {
      const s = await shop();
      const { jobId, estimate } = await quotedSent(s);
      const before = await stateOf(s, jobId);
      await db.admin`
        delete from identity.role_permissions p using identity.memberships m
         where m.user_id = ${s.owner.userId} and m.business_id = ${s.businessId}
           and p.role_id = m.role_id and p.permission_key = ${lost}`;

      const without = await byHand(s, s.owner, estimate.id);
      await db.admin`
        update identity.memberships set active = false
         where user_id = ${s.owner.userId} and business_id = ${s.businessId}`;
      const removed = await byHand(s, s.owner, estimate.id);

      await refused(without, 403, "permission_denied");
      await refused(removed, 404, "not_found");
      expect(await stateOf(s, jobId)).toEqual(before);
    }
  });

  it("Given an owner of business A, when they decide business B's estimate by hand, naming either business, then they get 404", async () => {
    const a = await shop();
    const b = await shop();
    const { jobId, estimate } = await quotedSent(b);
    const before = await stateOf(b, jobId);

    const answers = [await byHand(a, a.owner, estimate.id), await byHand(b, a.owner, estimate.id)];

    for (const response of answers) await refused(response, 404, "not_found");
    expect(await stateOf(b, jobId)).toEqual(before);
    // Its own owner can: the 404s are about the business, not a missing route or estimate.
    expect((await answer(await byHand(b, b.owner, estimate.id))).status).toBe("approved");
  });
});

/** The example lines with one text changed: the total stays. */
const rewordedLines = exampleLines.map((line, index) =>
  index === 0 ? { ...line, text: "Rekey cylinder, back door" } : line,
);
/** Other lines with the example lines' subtotal. */
const swappedLines = [
  { text: "Keypad lock", quantity: 1, unitCents: 33_400 },
  { text: "Install labor", quantity: 2, unitCents: 5000 },
];

/** What no answer ever holds as an `updatedAt`. */
const badTimes = [
  "2026-12-22T10:00:00Z",
  "2026-12-22T10:00:00.123456Z",
  "2026-12-22T10:00:00.123+02:00",
  "yesterday",
  null,
  "0000-01-01T00:00:00.000Z",
];

/** A draft the owner opened (`seen`), then edited (`now`). */
async function changedDraft(s: Shop, changes: object) {
  const { jobId, estimate } = await phoneDraft(s);
  const seen = await answer(await read(s, s.owner, estimate.id));
  const now = await answer(await edit(s, s.owner, estimate.id, changes));
  return { jobId, seen, now };
}

describe("estimates by hand: what the person saw", () => {
  it("Given a draft whose line text changed and whose total stayed the same after the owner opened it, when the owner approves or declines it with the old updatedAt, then it answers 409 estimate_changed and nothing changes", async () => {
    const s = await shop();
    const { jobId, seen, now } = await changedDraft(s, { lines: rewordedLines });
    const before = await stateOf(s, jobId);

    const answers = [
      await byHand(s, s.owner, seen.id, { decision: "approved", updatedAt: seen.updatedAt }),
      await byHand(s, s.owner, seen.id, { decision: "declined", updatedAt: seen.updatedAt }),
    ];

    expect(now.totalCents).toBe(seen.totalCents);
    for (const response of answers) await refused(response, 409, "estimate_changed");
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given a draft whose lines were replaced by others with the same total after the owner opened it, when the owner approves it with the old updatedAt, then it answers 409 estimate_changed and nothing changes", async () => {
    const s = await shop();
    const { jobId, seen, now } = await changedDraft(s, { lines: swappedLines });
    const before = await stateOf(s, jobId);

    const response = await byHand(s, s.owner, seen.id, { updatedAt: seen.updatedAt });

    expect(now.totalCents).toBe(seen.totalCents);
    await refused(response, 409, "estimate_changed");
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given a draft whose note or valid days changed after the owner opened it, when the owner approves it with the old updatedAt, then it answers 409 estimate_changed and nothing changes", async () => {
    const s = await shop();

    for (const changes of [{ note: "Parts next week" }, { validDays: 7 }]) {
      const { jobId, seen } = await changedDraft(s, changes);
      const before = await stateOf(s, jobId);

      const response = await byHand(s, s.owner, seen.id, { updatedAt: seen.updatedAt });

      await refused(response, 409, "estimate_changed");
      expect(await stateOf(s, jobId)).toEqual(before);
    }
  });

  it("Given a decision refused with estimate_changed, when the owner reads the estimate again and approves it with the new updatedAt and the same Idempotency-Key, then it answers 200 approved", async () => {
    const s = await shop();
    const { seen } = await changedDraft(s, { lines: rewordedLines });
    const key = randomUUID();
    const first = await byHand(s, s.owner, seen.id, { updatedAt: seen.updatedAt }, key);
    const fresh = await answer(await read(s, s.owner, seen.id));

    const response = await byHand(s, s.owner, seen.id, { updatedAt: fresh.updatedAt }, key);

    await refused(first, 409, "estimate_changed");
    expect(await answer(response)).toMatchObject({ status: "approved", lines: fresh.lines });
  });

  it("Given a draft, sent or expired estimate nobody changed, when the owner approves it with the updatedAt any estimate route answered last, then it answers 200 approved", async () => {
    const s = await shop();
    const edited = async () =>
      (await changedDraft(s, { lines: rewordedLines, note: "Side door" })).now;
    const expired = async () => {
      const { estimate } = await quotedSent(s);
      await expire(estimate.id);
      return answer(await read(s, s.owner, estimate.id));
    };
    const readByJob = async () => {
      const { jobId } = await phoneDraft(s);
      return answer(await readForJob(s, s.owner, jobId));
    };
    const cases = [
      { status: "draft", last: (await phoneDraft(s)).estimate },
      { status: "draft", last: await edited() },
      { status: "draft", last: await readByJob() },
      { status: "draft", last: (await twoVersions(s)).second },
      { status: "sent", last: (await quotedSent(s)).estimate },
      { status: "expired", last: await expired() },
    ];

    for (const { status, last } of cases) {
      const response = await byHand(s, s.owner, last.id, { updatedAt: last.updatedAt });

      expect(last.status).toBe(status);
      expect((await answer(response)).status).toBe("approved");
    }
  });

  it("Given a draft whose total also changed, when the owner approves it with the old totalCents and the old updatedAt, then it answers 409 total_changed", async () => {
    const s = await shop();
    const { seen } = await changedDraft(s, { lines: rewordedLines, taxBasisPoints: 0 });

    const response = await byHand(s, s.owner, seen.id, {
      totalCents: seen.totalCents,
      updatedAt: seen.updatedAt,
    });

    await refused(response, 409, "total_changed");
  });

  it("Given a draft with no lines, a replaced estimate or a closed job, when the owner approves it with an old updatedAt, then it answers no_lines, estimate_replaced or job_closed as before", async () => {
    const s = await shop();
    const empty = await changedDraft(s, { lines: [] });
    const { first, second } = await twoVersions(s);
    await answer(await send(s, s.owner, second.id));
    const closed = await changedDraft(s, { lines: rewordedLines });
    await endJob(s, closed.jobId, "canceled");

    const noLines = await byHand(s, s.owner, empty.seen.id, {
      totalCents: 0,
      updatedAt: empty.seen.updatedAt,
    });
    const replaced = await byHand(s, s.owner, first.id, { updatedAt: first.updatedAt });
    const jobClosed = await byHand(s, s.owner, closed.seen.id, {
      updatedAt: closed.seen.updatedAt,
    });

    await refused(noLines, 422, "no_lines");
    await refused(replaced, 409, "estimate_replaced");
    await refused(jobClosed, 409, "job_closed");
  });

  it("Given a draft whose line text changed, when the owner approves it with no updatedAt and the right totalCents, then it answers 200 approved", async () => {
    const s = await shop();
    const { now } = await changedDraft(s, { lines: rewordedLines });

    const response = await byHand(s, s.owner, now.id, { totalCents: now.totalCents });

    expect(await answer(response)).toMatchObject({ status: "approved", lines: now.lines });
  });

  it("Given an updatedAt that is not a UTC time with 3 decimals (no decimals, microseconds, an offset, a word, null or year 0000), when it is sent, then it answers 400 validation_failed and nothing changes", async () => {
    const s = await shop();
    const { jobId, estimate } = await phoneDraft(s);
    const before = await stateOf(s, jobId);

    for (const updatedAt of badTimes) {
      const response = await byHand(s, s.owner, estimate.id, { updatedAt });

      await refused(response, 400, "validation_failed");
    }
    expect(await stateOf(s, jobId)).toEqual(before);
  });
});

describe("estimates by hand: an edit at the same moment", () => {
  it("Given an edit that keeps the total and an approve with the updatedAt from before it, when both wait on the job's lock and the edit is first, then the edit is saved, the approve answers 409 estimate_changed and no event is written", async () => {
    const s = await shop();
    const { jobId, estimate } = await phoneDraft(s);

    const [edited, approved] = await inOrderAtJobRow(db.admin, jobId, [
      () => edit(s, s.owner, estimate.id, { lines: rewordedLines }),
      () => byHand(s, s.owner, estimate.id, { updatedAt: estimate.updatedAt }),
    ]);

    const saved = await answer(edited as Response);
    expect(saved.lines).toMatchObject(rewordedLines);
    await refused(approved as Response, 409, "estimate_changed");
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(saved);
    expect(await estimateEvents(s)).toEqual([]);
  });

  it("Given the same two, when the approve is first, then it is approved with the lines the owner saw and the edit answers 409 estimate_frozen", async () => {
    const s = await shop();
    const { jobId, estimate } = await phoneDraft(s);

    const [approved, edited] = await inOrderAtJobRow(db.admin, jobId, [
      () => byHand(s, s.owner, estimate.id, { updatedAt: estimate.updatedAt }),
      () => edit(s, s.owner, estimate.id, { lines: rewordedLines }),
    ]);

    const saved = await answer(approved as Response);
    expect(saved).toMatchObject({ status: "approved", lines: estimate.lines });
    await refused(edited as Response, 409, "estimate_frozen");
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(saved);
  });
});

describe("estimates by hand: repeats with updatedAt", () => {
  it("Given a decide by hand with updatedAt, when it comes again with the same Idempotency-Key and body, then it answers the first answer and one event is written", async () => {
    const s = await shop();
    const { estimate } = await phoneDraft(s);
    const key = randomUUID();
    const body = { updatedAt: estimate.updatedAt };
    const first = await answer(await byHand(s, s.owner, estimate.id, body, key));

    const again = await byHand(s, s.owner, estimate.id, body, key);

    expect(await answer(again)).toEqual(first);
    expect(await estimateEvents(s)).toHaveLength(1);
  });

  it("Given an estimate approved by hand, when the owner approves it again with a new key and the updatedAt from before the decision, then it answers 200 with the first decidedAt, decidedHow and decidedBy; a decline answers 409 already_decided", async () => {
    const s = await shop();
    const { estimate } = await phoneDraft(s);
    const { updatedAt } = estimate;
    const first = await answer(await byHand(s, s.owner, estimate.id, { how: "phone", updatedAt }));

    const again = await byHand(s, s.owner, estimate.id, { how: "message", updatedAt });
    const declined = await byHand(s, s.owner, estimate.id, { decision: "declined", updatedAt });

    expect(await answer(again)).toEqual(first);
    expect(first).toMatchObject({ decidedHow: "phone", decidedBy: s.owner.userId });
    await refused(declined, 409, "already_decided");
  });

  it("Given a decide by hand, when the same Idempotency-Key comes with another updatedAt, then it answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const { estimate } = await phoneDraft(s);
    const key = randomUUID();
    const first = await answer(
      await byHand(s, s.owner, estimate.id, { updatedAt: estimate.updatedAt }, key),
    );

    const response = await byHand(s, s.owner, estimate.id, { updatedAt: first.updatedAt }, key);

    expect(first.updatedAt).not.toBe(estimate.updatedAt);
    await refused(response, 409, "idempotency_key_reused");
  });
});

describe("estimates by hand: permissions with updatedAt", () => {
  it("Given a tech assigned to the job, when they decide its estimate with a right or an old updatedAt, then they get 403 permission_denied and nothing changes", async () => {
    const s = await shop();
    const { jobId, seen, now } = await changedDraft(s, { lines: rewordedLines });
    await assign(s, jobId);
    const before = await stateOf(s, jobId);

    for (const { updatedAt } of [now, seen]) {
      const response = await byHand(s, s.ann, seen.id, { updatedAt });

      await refused(response, 403, "permission_denied");
    }
    expect(await stateOf(s, jobId)).toEqual(before);
  });

  it("Given an owner of business A, when they decide business B's estimate with a right or an old updatedAt, then they get 404 both times", async () => {
    const a = await shop();
    const b = await shop();
    const { jobId, seen, now } = await changedDraft(b, { lines: rewordedLines });
    const before = await stateOf(b, jobId);

    for (const { updatedAt } of [now, seen]) {
      const response = await byHand(b, a.owner, seen.id, { updatedAt });

      await refused(response, 404, "not_found");
    }
    expect(await stateOf(b, jobId)).toEqual(before);
  });
});

/** A send that says which `updatedAt` the person saw. */
const sendSeen = (
  s: Shop,
  who: Person,
  id: string,
  updatedAt: string | null,
  key: string = randomUUID(),
) => call(who, "POST", `/v1/estimates/${id}/send`, { businessId: s.businessId, updatedAt }, key);

const theirChanges = {
  lines: [{ text: "Ann's line", quantity: 1, unitCents: 1100 }],
  note: "Ann's note",
};

/** A draft the owner opened (`seen`), then the job's tech saved (`now`). */
async function savedByTech(
  s: Shop,
  changes: object = theirChanges,
  make: (s: Shop) => Promise<{ jobId: string; estimate: Estimate }> = draft,
) {
  const { jobId, estimate } = await make(s);
  await assign(s, jobId);
  const seen = await answer(await read(s, s.owner, estimate.id));
  const now = await answer(await edit(s, s.ann, estimate.id, changes));
  return { jobId, seen, now };
}

describe("estimates: edit and send what the person saw", () => {
  it("Given a draft another person saved after the owner opened it, when the owner edits it with the old updatedAt, then it answers 409 estimate_changed and the other person's lines, note and totals stay", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s);

    const response = await edit(s, s.owner, seen.id, {
      lines: rewordedLines,
      note: "Mine",
      updatedAt: seen.updatedAt,
    });

    await refused(response, 409, "estimate_changed");
    expect(now).toMatchObject({ ...theirChanges, subtotalCents: 1100 });
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
  });

  it("Given a draft another person saved after the owner opened it, when the owner sends it with the old updatedAt, then it answers 409 estimate_changed, it stays a draft and no EstimateSent is written", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s);

    const response = await sendSeen(s, s.owner, seen.id, seen.updatedAt);

    await refused(response, 409, "estimate_changed");
    expect(now.status).toBe("draft");
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
    expect(await estimateEvents(s, "EstimateSent")).toEqual([]);
  });

  it("Given a draft nobody else changed, when it is edited, edited again and sent, each with the updatedAt of the answer before, then each answers 200", async () => {
    const s = await shop();
    const { estimate } = await draft(s);

    const first = await answer(
      await edit(s, s.owner, estimate.id, { note: "One", updatedAt: estimate.updatedAt }),
    );
    const second = await answer(
      await edit(s, s.owner, estimate.id, { lines: rewordedLines, updatedAt: first.updatedAt }),
    );
    const last = await answer(await sendSeen(s, s.owner, estimate.id, second.updatedAt));

    expect(last).toMatchObject({ status: "sent", note: "One", lines: rewordedLines });
  });

  it("Given a draft another person saved, when the owner edits or sends it with no updatedAt, then it answers 200 as before", async () => {
    const s = await shop();
    const { seen } = await savedByTech(s);

    const edited = await answer(await edit(s, s.owner, seen.id, { note: "Mine" }));
    const mailed = await answer(await send(s, s.owner, seen.id));

    expect(edited).toMatchObject({ ...theirChanges, note: "Mine" });
    expect(mailed.status).toBe("sent");
  });

  it("Given an old updatedAt, when a closed job's, a sent or an approved estimate is edited or sent, then it answers job_closed, estimate_frozen or estimate_approved as before; a send of a draft with no lines answers no_lines", async () => {
    const s = await shop();
    const closed = await savedByTech(s);
    await endJob(s, closed.jobId, "canceled");
    const mailed = await savedByTech(s);
    await answer(await send(s, s.owner, mailed.seen.id));
    const { first, second } = await twoVersions(s);
    await answer(await edit(s, s.owner, second.id, theirChanges));
    await decide(s, first.id, "approved");
    const empty = await savedByTech(s, { lines: [] });
    const cases = [
      { seen: closed.seen, code: "job_closed" },
      { seen: mailed.seen, code: "estimate_frozen" },
      { seen: second, code: "estimate_approved" },
    ];

    for (const { seen, code } of cases) {
      const { updatedAt } = seen;
      await refused(await edit(s, s.owner, seen.id, { note: "Mine", updatedAt }), 409, code);
      await refused(await sendSeen(s, s.owner, seen.id, updatedAt), 409, code);
    }
    const noLines = await sendSeen(s, s.owner, empty.seen.id, empty.seen.updatedAt);
    await refused(noLines, 422, "no_lines");
  });

  it("Given an old updatedAt, when an edit is also over the highest total, or a send has no customer email, then it answers 409 estimate_changed", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s, theirChanges, phoneDraft);
    const { updatedAt } = seen;
    const lines = [{ text: "Safe", quantity: 1, unitCents: MAX_QUOTED_PRICE_CENTS }];

    const tooLarge = await edit(s, s.owner, seen.id, { lines, updatedAt });
    const noEmail = await sendSeen(s, s.owner, seen.id, updatedAt);

    await refused(tooLarge, 409, "estimate_changed");
    await refused(noEmail, 409, "estimate_changed");
    // With the right time each gives its own refusal, so both had the second problem too.
    const right = { lines, updatedAt: now.updatedAt };
    await refused(await edit(s, s.owner, seen.id, right), 422, "total_too_large");
    await refused(await sendSeen(s, s.owner, seen.id, now.updatedAt), 422, "no_customer_email");
  });

  it("Given an updatedAt that is not a UTC time with 3 decimals, when an edit or a send holds it, then it answers 400 validation_failed and nothing changes", async () => {
    const s = await shop();
    const { estimate } = await draft(s);

    for (const updatedAt of badTimes) {
      const edited = await edit(s, s.owner, estimate.id, { note: "Mine", updatedAt });
      const mailed = await sendSeen(s, s.owner, estimate.id, updatedAt);

      await refused(edited, 400, "validation_failed");
      await refused(mailed, 400, "validation_failed");
    }
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(estimate);
  });
});

describe("estimates: an edit and another write at the same moment", () => {
  it("Given two edits with the same updatedAt, when both wait on the job's lock, then the first is saved and the second answers 409 estimate_changed", async () => {
    const s = await shop();
    const { jobId, estimate } = await draft(s);
    const { updatedAt } = estimate;

    const [first, second] = await inOrderAtJobRow(db.admin, jobId, [
      () => edit(s, s.owner, estimate.id, { lines: rewordedLines, updatedAt }),
      () => edit(s, s.owner, estimate.id, { lines: swappedLines, updatedAt }),
    ]);

    const saved = await answer(first as Response);
    expect(saved.lines).toMatchObject(rewordedLines);
    await refused(second as Response, 409, "estimate_changed");
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(saved);
  });

  it("Given an edit and a send with the same updatedAt, when both wait on the job's lock and the edit is first, then the send answers 409 estimate_changed; when the send is first, the edit answers 409 estimate_frozen", async () => {
    const s = await shop();
    const one = await draft(s);
    const other = await draft(s);
    const editOf = ({ id, updatedAt }: Estimate) =>
      edit(s, s.owner, id, { lines: rewordedLines, updatedAt });
    const sendOf = ({ id, updatedAt }: Estimate) => sendSeen(s, s.owner, id, updatedAt);

    const [edited, sendAfter] = await inOrderAtJobRow(db.admin, one.jobId, [
      () => editOf(one.estimate),
      () => sendOf(one.estimate),
    ]);
    const [mailed, editAfter] = await inOrderAtJobRow(db.admin, other.jobId, [
      () => sendOf(other.estimate),
      () => editOf(other.estimate),
    ]);

    const saved = await answer(edited as Response);
    await refused(sendAfter as Response, 409, "estimate_changed");
    expect(await answer(await read(s, s.owner, one.estimate.id))).toEqual(saved);
    const frozen = await answer(mailed as Response);
    expect(frozen).toMatchObject({ status: "sent", lines: other.estimate.lines });
    await refused(editAfter as Response, 409, "estimate_frozen");
    expect(await answer(await read(s, s.owner, other.estimate.id))).toEqual(frozen);
  });
});

describe("estimates: edit and send repeats with updatedAt", () => {
  it("Given a send with updatedAt, when it comes again with the same Idempotency-Key and body, then it answers 200 with the sent estimate and one EstimateSent is written", async () => {
    const s = await shop();
    const { estimate } = await draft(s);
    const key = randomUUID();
    const first = await answer(await sendSeen(s, s.owner, estimate.id, estimate.updatedAt, key));

    const again = await sendSeen(s, s.owner, estimate.id, estimate.updatedAt, key);

    expect(first.status).toBe("sent");
    expect(await answer(again)).toEqual(first);
    expect(await estimateEvents(s, "EstimateSent")).toHaveLength(1);
  });

  it("Given a send with updatedAt that landed, when the same Idempotency-Key comes with another updatedAt, then it answers 409 idempotency_key_reused", async () => {
    const s = await shop();
    const { estimate } = await draft(s);
    const key = randomUUID();
    const first = await answer(await sendSeen(s, s.owner, estimate.id, estimate.updatedAt, key));

    const response = await sendSeen(s, s.owner, estimate.id, first.updatedAt, key);

    expect(first.updatedAt).not.toBe(estimate.updatedAt);
    await refused(response, 409, "idempotency_key_reused");
  });

  it("Given a send refused with estimate_changed, when it comes with the new updatedAt and the same Idempotency-Key, then it answers 200 sent", async () => {
    const s = await shop();
    const { seen, now } = await savedByTech(s);
    const key = randomUUID();
    const first = await sendSeen(s, s.owner, seen.id, seen.updatedAt, key);

    const response = await sendSeen(s, s.owner, seen.id, now.updatedAt, key);

    await refused(first, 409, "estimate_changed");
    expect(await answer(response)).toMatchObject({ status: "sent", lines: now.lines });
  });

  it("Given an edit that landed, when the same edit comes again with the updatedAt from before it, then it answers 409 estimate_changed and the saved estimate stays as it was", async () => {
    const s = await shop();
    const { estimate } = await draft(s);
    const body = { lines: rewordedLines, updatedAt: estimate.updatedAt };
    const saved = await answer(await edit(s, s.owner, estimate.id, body));

    const again = await edit(s, s.owner, estimate.id, body);

    await refused(again, 409, "estimate_changed");
    expect(await answer(await read(s, s.owner, estimate.id))).toEqual(saved);
  });
});

describe("estimates: edit and send permissions with updatedAt", () => {
  it("Given a tech assigned to the job, when they edit or send its estimate with the right updatedAt, then it works; with an old one they get 409 estimate_changed", async () => {
    const s = await shop();
    const { jobId, seen, now } = await changedDraft(s, { note: "The owner's note" });
    await assign(s, jobId);
    await db.admin`
      update customers.customers set email = 'carla@example.com'
       where id = (select customer_id from jobs.jobs where id = ${jobId})`;
    const old = { note: "Ann's note", updatedAt: seen.updatedAt };

    const oldEdit = await edit(s, s.ann, seen.id, old);
    const oldSend = await sendSeen(s, s.ann, seen.id, seen.updatedAt);
    const edited = await edit(s, s.ann, seen.id, { ...old, updatedAt: now.updatedAt });

    await refused(oldEdit, 409, "estimate_changed");
    await refused(oldSend, 409, "estimate_changed");
    const saved = await answer(edited);
    expect(saved.note).toBe("Ann's note");
    const mailed = await sendSeen(s, s.ann, seen.id, saved.updatedAt);
    expect((await answer(mailed)).status).toBe("sent");
  });

  it("Given a tech not assigned to the job, or an owner of another business, when they edit or send the estimate with a right or an old updatedAt, then they get 404 both times", async () => {
    const s = await shop();
    const other = await shop();
    const { seen, now } = await changedDraft(s, { note: "The owner's note" });
    // The other owner names either business.
    const callers = [
      { names: s, who: s.ann },
      { names: s, who: other.owner },
      { names: other, who: other.owner },
    ];

    for (const { names, who } of callers) {
      for (const { updatedAt } of [now, seen]) {
        const edited = await edit(names, who, seen.id, { note: "Mine", updatedAt });
        const mailed = await sendSeen(names, who, seen.id, updatedAt);

        await refused(edited, 404, "not_found");
        await refused(mailed, 404, "not_found");
      }
    }
    expect(await answer(await read(s, s.owner, seen.id))).toEqual(now);
  });
});
