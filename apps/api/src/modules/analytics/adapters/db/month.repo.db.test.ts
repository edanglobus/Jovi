// The summary behind the month.repo.ts reads (B177). Spec: agent-os/specs/2026-12-15-2115-monthly-stats
// (acceptance "Nightly check", the warning lines, and "Kept up to date", the two-transactions
// line). pgTAP sees neither a warning nor two transactions at once, so these use superuser
// clients: the cron job runs the check as the owner.
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let testDb: TestDb;
const clients: postgres.Sql[] = [];
let notices: postgres.Notice[] = [];

/** A second superuser client on the test database; `onNotice` collects its warnings. */
function ownerClient(collectNotices = false) {
  const { host, port, user, pass } = testDb.admin.options;
  const client = postgres({
    host,
    port,
    user,
    password: pass ?? undefined,
    database: testDb.name,
    max: 1,
    prepare: false,
    onnotice: (notice) => {
      if (collectNotices) notices.push(notice);
    },
  });
  clients.push(client);
  return client;
}

beforeAll(async () => {
  testDb = await startTestDb();
}, 60_000);

afterAll(async () => {
  await Promise.all(clients.map((client) => client.end({ timeout: 5 })));
  await testDb?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

interface Business {
  businessId: string;
  ownerId: string;
  techId: string;
  jobTypeId: string;
  customerId: string;
}

/** A business with an owner, a tech, one job type and one customer, written as the owner. */
async function business(name: string, timeZone: string): Promise<Business> {
  const ids = {
    businessId: randomUUID(),
    ownerId: randomUUID(),
    techId: randomUUID(),
    jobTypeId: randomUUID(),
    customerId: randomUUID(),
  };
  const sql = testDb.admin;
  for (const person of [ids.ownerId, ids.techId]) {
    const phone = nextPhone();
    await sql`insert into auth.users (id, phone, phone_confirmed_at) values (${person}, ${phone.slice(1)}, now())`;
    await sql`insert into identity.users (id, phone, name) values (${person}, ${phone}, 'Person')`;
  }
  await sql`
    insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (${ids.businessId}, ${name}, ${timeZone}, 40)`;
  await sql`
    insert into jobs.job_types (id, business_id, key, name, icon, duration_minutes)
    values (${ids.jobTypeId}, ${ids.businessId}, 'car_lockout', 'Lockout', 'car', 30)`;
  await sql`
    insert into customers.customers (id, business_id, phone, name, last_address, job_count)
    values (${ids.customerId}, ${ids.businessId}, ${nextPhone()}, 'Carla', '1 Main St', 1)`;
  return ids;
}

async function newJob(biz: Business): Promise<string> {
  const jobId = randomUUID();
  await testDb.admin`
    insert into jobs.jobs (id, business_id, customer_id, job_type_id, address, created_by)
    values (${jobId}, ${biz.businessId}, ${biz.customerId}, ${biz.jobTypeId}, '1 Main St', ${biz.ownerId})`;
  return jobId;
}

/** Walks a job along the legal order to done, on the given client or transaction. */
async function closeDone(
  sql: postgres.Sql | postgres.TransactionSql,
  biz: Business,
  jobId: string,
  amountCents: number,
  closedAt: string,
) {
  await sql`update jobs.jobs set status = 'accepted', tech_id = ${biz.techId} where id = ${jobId}`;
  await sql`update jobs.jobs set status = 'on_the_way' where id = ${jobId}`;
  await sql`update jobs.jobs set status = 'arrived' where id = ${jobId}`;
  await sql`
    update jobs.jobs set status = 'done', amount_cents = ${amountCents}, payment_method = 'cash',
           paid_to = 'tech', tech_percent = 40, tech_share_cents = ${amountCents * 0.4},
           business_share_cents = ${amountCents * 0.6}, closed_at = ${closedAt}, closed_by = ${biz.techId}
     where id = ${jobId}`;
}

/** Runs the nightly check as the owner; gives the warnings it raised. */
async function runCheck(owner: postgres.Sql) {
  notices = [];
  await owner`select analytics.check_monthly_stats()`;
  return notices.filter((notice) => notice.severity === "WARNING");
}

describe("monthly stats nightly check report", () => {
  it("given no drift, when the check runs, then it raises no warning", async () => {
    const owner = ownerClient(true);
    const biz = await business("Quiet Keys", "America/New_York");
    await closeDone(testDb.admin, biz, await newJob(biz), 15000, "2026-05-10T15:00:00Z");

    const warnings = await runCheck(owner);

    expect(warnings).toEqual([]);
  });

  it("given 2 drifted months in 2 businesses, when the check runs, then it raises one warning with the two counts and no business id, tech id, job type id or cents", async () => {
    const owner = ownerClient(true);
    const keyPro = await business("Key Pro", "America/New_York");
    const bobLocks = await business("Bob Locks", "America/Chicago");
    await closeDone(testDb.admin, keyPro, await newJob(keyPro), 12345, "2026-07-10T15:00:00Z");
    await closeDone(testDb.admin, bobLocks, await newJob(bobLocks), 67890, "2026-06-10T15:00:00Z");
    await testDb.admin`
      update analytics.monthly_stats set revenue_cents = 55511
       where business_id = ${keyPro.businessId} and month = '2026-07-01'`;
    await testDb.admin`
      update analytics.monthly_stats
         set jobs_done = 0, revenue_cents = 0, tech_share_cents = 0, business_share_cents = 0
       where business_id = ${bobLocks.businessId} and month = '2026-06-01'`;

    const warnings = await runCheck(owner);

    expect(warnings.map((warning) => warning.message)).toEqual([
      "monthly stats check: 2 drifted months in 2 businesses",
    ]);
    const text = JSON.stringify(warnings);
    for (const secret of [
      keyPro.businessId,
      bobLocks.businessId,
      keyPro.techId,
      bobLocks.techId,
      keyPro.jobTypeId,
      bobLocks.jobTypeId,
      "12345",
      "67890",
      "55511",
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("monthly stats kept up to date", () => {
  it("given two Key Pro jobs closing done in the same month in two transactions at once, when both commit, then the month row counts both", async () => {
    const keyPro = await business("Key Pro Twin", "America/New_York");
    const [firstJob, secondJob] = [await newJob(keyPro), await newJob(keyPro)];
    const first = ownerClient();
    const second = ownerClient();
    let firstClosed!: () => void;
    const firstHasClosed = new Promise<void>((resolve) => {
      firstClosed = resolve;
    });
    let letFirstCommit!: () => void;
    const firstMayCommit = new Promise<void>((resolve) => {
      letFirstCommit = resolve;
    });

    // The first close stays open until the second one has started, then both commit.
    const firstTx = first.begin(async (sql) => {
      await closeDone(sql, keyPro, firstJob as string, 10000, "2026-08-10T15:00:00Z");
      firstClosed();
      await firstMayCommit;
    });
    await Promise.race([firstHasClosed, firstTx]);
    const secondTx = second.begin(async (sql) => {
      await closeDone(sql, keyPro, secondJob as string, 20000, "2026-08-20T15:00:00Z");
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    letFirstCommit();
    await Promise.all([firstTx, secondTx]);

    const rows = await testDb.admin`
      select jobs_done, revenue_cents from analytics.monthly_stats
       where business_id = ${keyPro.businessId} and month = '2026-08-01'`;
    expect(rows.map((row) => ({ ...row }))).toEqual([{ jobs_done: 2, revenue_cents: "30000" }]);
  });
});
