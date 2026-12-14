// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Permissions").
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
});

afterAll(async () => {
  await db?.stop();
});

/** An owner made through the API, as a pilot owner would be. */
async function ownerWithBusiness(phone: string) {
  const userId = await db.signUp(phone);
  const businessId = randomUUID();
  const created = await db.app().request("/v1/businesses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${(await db.tokenFor(userId)).bearer}`,
    },
    body: JSON.stringify({
      id: businessId,
      name: `Locks ${phone}`,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  return { userId, businessId };
}

const lookup = (bearer: string, businessId: string, phone: string) =>
  db.app().request("/v1/customers/lookup", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ businessId, phone }),
  });

const addCustomer = (businessId: string, phone: string, name: string) =>
  db.admin`
    insert into customers.customers (business_id, phone, name, last_address)
    values (${businessId}, ${phone}, ${name}, '9 Oak Ave, Austin')`;

describe("POST /v1/customers/lookup against the real database", () => {
  it("given owner A and owner B, when B looks up a customer phone in A's business, then B gets 404 not_found and nothing of A shows", async () => {
    const a = await ownerWithBusiness("+15125550301");
    const b = await ownerWithBusiness("+15125550302");
    await addCustomer(a.businessId, "+15125550399", "Carla");
    const bToken = await db.tokenFor(b.userId);

    const response = await lookup(bToken.bearer, a.businessId, "+15125550399");

    const text = await response.text();
    expect(response.status).toBe(404);
    expect((JSON.parse(text) as ApiError).error.code).toBe("not_found");
    expect(text).not.toContain("Carla");
    expect(text).not.toContain("9 Oak Ave");
    expect(text).not.toContain("5125550399");
  });

  it("given owner A's token taken while A's membership was active, when the membership is turned off and A looks up a customer in that business, then A gets 403 permission_denied and the answer does not show the database's message", async () => {
    const a = await ownerWithBusiness("+15125550311");
    await addCustomer(a.businessId, "+15125550398", "Dana");
    const staleToken = await db.tokenFor(a.userId);
    await db.admin`
      update identity.memberships set active = false
       where business_id = ${a.businessId} and user_id = ${a.userId}`;

    const response = await lookup(staleToken.bearer, a.businessId, "+15125550398");

    const text = await response.text();
    expect(staleToken.caller.businesses[a.businessId]).toContain("customer.view");
    expect(response.status).toBe(403);
    expect((JSON.parse(text) as ApiError).error.code).toBe("permission_denied");
    expect(text).not.toContain("only someone who sees customers can look one up");
    expect(text).not.toContain("Dana");
  });
});
