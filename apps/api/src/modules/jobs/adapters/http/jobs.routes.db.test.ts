// Spec: agent-os/specs/2026-12-15-0552-job-number (B155). Runs with `pnpm test:db`: two creates at
// once in one business get two numbers in a row, through the real route. The rules are in
// supabase/tests/job_number.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

async function ownerWithBusiness(phone: string) {
  const userId = await db.signUp(phone);
  const businessId = randomUUID();
  const bearer = (await db.tokenFor(userId)).bearer;
  const created = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: `Locks ${phone}`,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb limit 1`;
  return { userId, businessId, jobTypeId: type?.id };
}

const numberOf = async (response: Response) =>
  ((await response.json()) as { job: { number?: unknown } }).job.number;

describe("job number through POST /v1/jobs on a real database", () => {
  it("given two jobs created at the same moment in one business, when both are saved, then they get two different numbers in a row", async () => {
    const owner = await ownerWithBusiness("+15125553001");
    const { bearer } = await db.tokenFor(owner.userId);
    const post = (phone: string) =>
      db.app().request("/v1/jobs", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({
          id: randomUUID(),
          businessId: owner.businessId,
          phone,
          address: "1 Main St",
          jobTypeId: owner.jobTypeId,
          customFields: {},
          allowOpenJob: true,
        }),
      });

    const [a, b] = await Promise.all([post("+15125559301"), post("+15125559302")]);

    expect([a.status, b.status]).toEqual([201, 201]);
    const numbers = [await numberOf(a), await numberOf(b)].sort();
    expect(numbers).toEqual([1001, 1002]);
  });

  it("given a create sent twice with the same id, when the second answers existing, then it answers the same number", async () => {
    const owner = await ownerWithBusiness("+15125553011");
    const { bearer } = await db.tokenFor(owner.userId);
    const id = randomUUID();
    const post = () =>
      db.app().request("/v1/jobs", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({
          id,
          businessId: owner.businessId,
          phone: "+15125559311",
          address: "1 Main St",
          jobTypeId: owner.jobTypeId,
          customFields: {},
        }),
      });

    const first = await post();
    const again = await post();

    expect(await numberOf(first)).toBe(1001);
    expect(await numberOf(again)).toBe(1001);
  });
});

describe("past scheduledAt through POST /v1/jobs on a real database", () => {
  it("given a retry of a saved job whose scheduledAt has passed, when POST /v1/jobs is sent with the same id, then it answers 201 with the saved job", async () => {
    const owner = await ownerWithBusiness("+15125553021");
    const { bearer } = await db.tokenFor(owner.userId);
    const id = randomUUID();
    const post = (scheduledAt: string) =>
      db.app().request("/v1/jobs", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({
          id,
          businessId: owner.businessId,
          phone: "+15125559321",
          address: "1 Main St",
          jobTypeId: owner.jobTypeId,
          customFields: {},
          scheduledAt,
        }),
      });
    const first = await post(new Date(Date.now() - 4 * 60_000).toISOString());

    const again = await post(new Date(Date.now() - 60 * 60_000).toISOString());

    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(((await again.json()) as { job: { id: string } }).job.id).toBe(id);
  });
});

// B65 job percent through the real routes. Spec: agent-os/specs/2026-12-15-0628-job-percent.
// The rules are in supabase/tests/job_percent.sql.
const send = (
  app: ReturnType<TestDb["app"]>,
  bearer: string,
  method: string,
  path: string,
  payload: unknown,
  key?: string,
) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(payload),
  });

/** An owner, a tech (Ann, joined by invite) and an arrived job of hers. */
async function ownerAnnAndArrivedJob(ownerPhone: string, annPhone: string) {
  const owner = await ownerWithBusiness(ownerPhone);
  const ownerBearer = (await db.tokenFor(owner.userId)).bearer;
  const annId = await db.signUp(annPhone);
  const invite = await send(db.app(), ownerBearer, "POST", "/v1/invites", {
    businessId: owner.businessId,
    phone: annPhone,
    name: "Ann",
  });
  const { token } = (await invite.json()) as { token: string };
  const annBearer = (await db.tokenFor(annId)).bearer;
  expect((await send(db.app(), annBearer, "POST", "/v1/invites/join", { token })).status).toBe(200);
  const annToken = (await db.tokenFor(annId)).bearer;
  const jobId = randomUUID();
  const created = await send(db.app(), ownerBearer, "POST", "/v1/jobs", {
    id: jobId,
    businessId: owner.businessId,
    phone: "+15125559400",
    address: "1 Main St",
    jobTypeId: owner.jobTypeId,
    customFields: {},
    allowOpenJob: true,
  });
  expect(created.status).toBe(201);
  const assigned = await send(db.app(), ownerBearer, "POST", `/v1/jobs/${jobId}/assign`, {
    businessId: owner.businessId,
    techId: annId,
    allowOverlap: true,
  });
  expect(assigned.status).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await send(db.app(), annToken, "POST", `/v1/jobs/${jobId}/status`, {
      businessId: owner.businessId,
      status,
    });
    expect(moved.status).toBe(200);
  }
  return { ...owner, ownerBearer, annToken, jobId };
}

describe("job percent through the real routes", () => {
  it("Given a tech at 35%, a business default of 30% and a job at 50%, when the tech closes it for $200 with $40 parts paid by the tech, then the tech share is $120 ($40 + 50% of $160), the job keeps tech_percent 50 and the ledger line matches", async () => {
    const s = await ownerAnnAndArrivedJob("+15125553101", "+15125553102");
    const set = await send(db.app(), s.ownerBearer, "PUT", `/v1/jobs/${s.jobId}/percent`, {
      businessId: s.businessId,
      jobPercent: 50,
    });

    const closed = await send(
      db.app(),
      s.annToken,
      "POST",
      `/v1/jobs/${s.jobId}/close`,
      {
        businessId: s.businessId,
        result: "done",
        amountCents: 20_000,
        parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
        paymentMethod: "card",
      },
      randomUUID(),
    );

    expect(set.status).toBe(200);
    expect(closed.status).toBe(200);
    const [job] = await db.admin`
      select tech_percent, tech_share_cents, job_percent from jobs.jobs where id = ${s.jobId}`;
    const [line] = await db.admin`
      select cents from ledger.entries where job_id = ${s.jobId} and kind = 'job'`;
    expect([job?.tech_percent, Number(job?.tech_share_cents), job?.job_percent]).toEqual([
      50, 12_000, 50,
    ]);
    expect(Number(line?.cents)).toBe(12_000);
  });

  it("Given a job closed at 50% (job percent), when the owner corrects its amount, then the correction splits with 50", async () => {
    const s = await ownerAnnAndArrivedJob("+15125553111", "+15125553112");
    await send(db.app(), s.ownerBearer, "PUT", `/v1/jobs/${s.jobId}/percent`, {
      businessId: s.businessId,
      jobPercent: 50,
    });
    await send(
      db.app(),
      s.annToken,
      "POST",
      `/v1/jobs/${s.jobId}/close`,
      {
        businessId: s.businessId,
        result: "done",
        amountCents: 20_000,
        parts: [],
        paymentMethod: "card",
      },
      randomUUID(),
    );

    const corrected = await send(
      db.app(),
      s.ownerBearer,
      "POST",
      `/v1/jobs/${s.jobId}/correct-amount`,
      { businessId: s.businessId, amountCents: 30_000, reason: "Price fixed" },
      randomUUID(),
    );

    expect(corrected.status).toBe(200);
    const [job] = await db.admin`
      select tech_percent, tech_share_cents from jobs.jobs where id = ${s.jobId}`;
    expect([job?.tech_percent, Number(job?.tech_share_cents)]).toEqual([50, 15_000]);
  });

  it("Given a done job, when the owner sets its percent, then they get 409 illegal_status_change and the job, its shares and its ledger line are unchanged", async () => {
    const s = await ownerAnnAndArrivedJob("+15125553121", "+15125553122");
    await send(
      db.app(),
      s.annToken,
      "POST",
      `/v1/jobs/${s.jobId}/close`,
      {
        businessId: s.businessId,
        result: "done",
        amountCents: 20_000,
        parts: [],
        paymentMethod: "card",
      },
      randomUUID(),
    );

    const response = await send(db.app(), s.ownerBearer, "PUT", `/v1/jobs/${s.jobId}/percent`, {
      businessId: s.businessId,
      jobPercent: 10,
    });

    expect(response.status).toBe(409);
    const [job] =
      await db.admin`select job_percent, tech_percent from jobs.jobs where id = ${s.jobId}`;
    expect([job?.job_percent, job?.tech_percent]).toEqual([null, 35]);
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). Optional customer email at create.
describe("customer email through POST /v1/jobs on a real database", () => {
  /** The customer's saved email; to_jsonb so a missing column reads as undefined. */
  const savedEmail = async (businessId: string, phone: string) => {
    const [row] = await db.admin<{ email: string | null }[]>`
      select to_jsonb(c) -> 'email' as email from customers.customers c
       where business_id = ${businessId} and phone = ${phone} and deleted_at is null`;
    return row?.email;
  };

  async function creator(ownerPhone: string) {
    const owner = await ownerWithBusiness(ownerPhone);
    const { bearer } = await db.tokenFor(owner.userId);
    const create = (phone: string, more: Record<string, unknown> = {}, id = randomUUID()) =>
      db.app().request("/v1/jobs", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({
          id,
          businessId: owner.businessId,
          phone,
          address: "1 Main St",
          jobTypeId: owner.jobTypeId,
          customFields: {},
          allowOpenJob: true,
          ...more,
        }),
      });
    return { ...owner, create };
  }

  it("Given an owner, when they create a job with customerEmail, then the customer is saved with that email and the answer's customer shows it", async () => {
    const owner = await creator("+15125553241");

    const response = await owner.create("+15125559401", { customerEmail: " Dana@Example.COM " });

    expect(response.status).toBe(201);
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ email: "dana@example.com" });
    expect(await savedEmail(owner.businessId, "+15125559401")).toBe("dana@example.com");
  });

  it("Given a customer with a saved email, when a new job is created for their phone without customerEmail, then the saved email stays", async () => {
    const owner = await creator("+15125553242");
    const first = await owner.create("+15125559402", { customerEmail: "dana@example.com" });

    const second = await owner.create("+15125559402");

    expect([first.status, second.status]).toEqual([201, 201]);
    const answer = (await second.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ pastJobCount: 2, email: "dana@example.com" });
    expect(await savedEmail(owner.businessId, "+15125559402")).toBe("dana@example.com");
  });

  it("Given a customer with a saved email, when a new job is created for their phone with another email, then the new email is saved", async () => {
    const owner = await creator("+15125553243");
    await owner.create("+15125559403", { customerEmail: "dana@example.com" });

    const second = await owner.create("+15125559403", { customerEmail: "dana.ray@example.com" });

    expect(second.status).toBe(201);
    const answer = (await second.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toMatchObject({ email: "dana.ray@example.com" });
    expect(await savedEmail(owner.businessId, "+15125559403")).toBe("dana.ray@example.com");
  });

  it("Given a job created with customerEmail, when the same job id is sent again with another email, then the saved job answers and the email does not change", async () => {
    const owner = await creator("+15125553244");
    const id = randomUUID();
    const first = await owner.create("+15125559404", { customerEmail: "dana@example.com" }, id);

    const again = await owner.create("+15125559404", { customerEmail: "other@example.com" }, id);

    expect(first.status).toBe(201);
    expect(again.status).toBeLessThan(300);
    expect(((await again.json()) as { job: { id: string } }).job.id).toBe(id);
    expect(await savedEmail(owner.businessId, "+15125559404")).toBe("dana@example.com");
  });

  it('Given a createJob with customerEmail "dana@", when it is sent, then it answers 400 validation_failed at path customerEmail and no job is saved', async () => {
    const owner = await creator("+15125553245");
    const id = randomUUID();

    const response = await owner.create("+15125559405", { customerEmail: "dana@" }, id);

    expect(response.status).toBe(400);
    const error = (
      (await response.json()) as { error: { code: string; details?: { path: string }[] } }
    ).error;
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((detail) => detail.path)).toEqual(["customerEmail"]);
    const [saved] = await db.admin<
      { n: number }[]
    >`select count(*)::int as n from jobs.jobs where id = ${id}`;
    expect(saved?.n).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187). The percent preview reads on a
// real database as jovi_api, and writes nothing.
describe("job percent preview through the real routes", () => {
  const counts = async () => {
    const [row] = await db.admin<{ audit: number; ledger: number }[]>`
      select (select count(*)::int from audit.log) as audit,
             (select count(*)::int from ledger.entries) as ledger`;
    return row;
  };

  it("Given the preview, when it is asked, then nothing is written (no audit row, no ledger line)", async () => {
    const s = await ownerAnnAndArrivedJob("+15125553131", "+15125553132");
    await db.admin`update jobs.jobs set quoted_price_cents = 18000 where id = ${s.jobId}`;
    const set = await send(db.app(), s.ownerBearer, "PUT", `/v1/jobs/${s.jobId}/percent`, {
      businessId: s.businessId,
      jobPercent: 40,
    });
    const before = await counts();
    const [jobBefore] =
      await db.admin`select to_jsonb(j) as row from jobs.jobs j where id = ${s.jobId}`;

    const response = await db
      .app()
      .request(`/v1/jobs/${s.jobId}/percent-preview?businessId=${s.businessId}`, {
        headers: { authorization: `Bearer ${s.ownerBearer}` },
      });

    expect(set.status).toBe(200);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(((await response.json()) as { preview: unknown }).preview).toEqual({
      jobId: s.jobId,
      jobPercent: 40,
      followPercent: 35,
      techName: "Ann",
      percent: 40,
      quotedPriceCents: 18000,
      partsCents: 0,
      split: { netCents: 18000, techCutCents: 7200, businessKeepsCents: 10800 },
    });
    expect(await counts()).toEqual(before);
    const [jobAfter] =
      await db.admin`select to_jsonb(j) as row from jobs.jobs j where id = ${s.jobId}`;
    expect(jobAfter?.row).toEqual(jobBefore?.row);
  });

  it("Given a done job, when the owner asks the preview, then 409 illegal_status_change", async () => {
    const s = await ownerAnnAndArrivedJob("+15125553141", "+15125553142");
    await send(
      db.app(),
      s.annToken,
      "POST",
      `/v1/jobs/${s.jobId}/close`,
      {
        businessId: s.businessId,
        result: "done",
        amountCents: 20_000,
        parts: [],
        paymentMethod: "card",
      },
      randomUUID(),
    );

    const response = await db
      .app()
      .request(`/v1/jobs/${s.jobId}/percent-preview?businessId=${s.businessId}`, {
        headers: { authorization: `Bearer ${s.ownerBearer}` },
      });

    expect(response.status).toBe(409);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "illegal_status_change",
    );
  });

  it("Given a tech of the business, when they ask the percent preview of any job, then 403 permission_denied", async () => {
    const s = await ownerAnnAndArrivedJob("+15125553151", "+15125553152");

    const response = await db
      .app()
      .request(`/v1/jobs/${s.jobId}/percent-preview?businessId=${s.businessId}`, {
        headers: { authorization: `Bearer ${s.annToken}` },
      });

    expect(response.status).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "permission_denied",
    );
  });
});
