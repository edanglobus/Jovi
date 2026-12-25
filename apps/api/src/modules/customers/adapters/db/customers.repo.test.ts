import { type PhoneE164, toE164 } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createCustomersRepo } from "./customers.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";
const e164 = (typed: string): PhoneE164 => {
  const phone = toE164(typed);
  if (!phone.ok) throw new Error(typed);
  return phone.value;
};
const CARLA_PHONE = e164("+15551234567");
const NEW_PHONE = e164("+15550000000");

describe("customers repo", () => {
  it("given a saved phone, when it is looked up, then the database function runs as the caller and the answer is mapped", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          outcome: "found",
          id: CARLA,
          business_id: BUSINESS,
          phone: "+15551234567",
          name: "Carla",
          last_address: "9 Oak Ave, Austin",
          job_count: 2,
          email: null,
          company: null,
          properties: [],
          last_job_amount_cents: 18000,
        },
      },
    ]);
    expect(await createCustomersRepo(db).findByPhone(OLIVE, BUSINESS, CARLA_PHONE)).toEqual({
      id: CARLA,
      businessId: BUSINESS,
      phone: "+15551234567",
      name: "Carla",
      pastJobCount: 2,
      email: null,
      company: null,
      properties: [],
      lastAddress: "9 Oak Ave, Austin",
      lastJobAmountCents: 18000,
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select customers.find_by_phone($1, $2) as answer",
        params: [BUSINESS, "+15551234567"],
      },
    ]);
  });

  it("given a saved phone whose customer has no done job, when it is looked up, then lastJobAmountCents is null", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          outcome: "found",
          id: CARLA,
          business_id: BUSINESS,
          phone: "+15551234567",
          name: "Carla",
          last_address: null,
          job_count: 2,
          email: null,
          company: null,
          properties: [],
          last_job_amount_cents: null,
        },
      },
    ]);

    const customer = await createCustomersRepo(db).findByPhone(OLIVE, BUSINESS, CARLA_PHONE);

    expect(customer).toHaveProperty("lastJobAmountCents", null);
  });

  it("given no customer for the phone, when it is looked up, then the answer is null", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
    expect(await createCustomersRepo(db).findByPhone(OLIVE, BUSINESS, NEW_PHONE)).toBeNull();
  });
});
