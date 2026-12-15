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
