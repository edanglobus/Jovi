import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createCustomersRepo } from "./customers.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";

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
        },
      },
    ]);
    expect(await createCustomersRepo(db).findByPhone(OLIVE, BUSINESS, "+15551234567")).toEqual({
      id: CARLA,
      businessId: BUSINESS,
      phone: "+15551234567",
      name: "Carla",
      pastJobCount: 2,
      lastAddress: "9 Oak Ave, Austin",
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select customers.find_by_phone($1, $2) as answer",
        params: [BUSINESS, "+15551234567"],
      },
    ]);
  });

  it("given no customer for the phone, when it is looked up, then the answer is null", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
    expect(await createCustomersRepo(db).findByPhone(OLIVE, BUSINESS, "+15550000000")).toBeNull();
  });
});
