import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000e2";

const callers: Record<string, Caller> = {
  olive: {
    userId: OLIVE,
    businesses: { [BUSINESS]: ["customer.view", "customer.erase", "job.create"] },
  },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
};

/**
 * A database that answers like customers.find_by_phone: Carla saved as +15551234567 with a done
 * job of 18000 cents, Dan saved as +15552223333 with past jobs but no done job.
 */
function setup(refuse = false) {
  const db = createFakeDb((_text, params) => {
    // What customers.find_by_phone raises when the live rights no longer allow customer.view.
    if (refuse) throw dbRefused("no customer.view");
    if (params[1] === "+15552223333") {
      return [
        {
          answer: {
            outcome: "found",
            id: DAN,
            business_id: params[0],
            phone: "+15552223333",
            name: "Dan",
            last_address: "4 Pine St, Austin",
            job_count: 2,
            last_job_amount_cents: null,
          },
        },
      ];
    }
    if (params[1] !== "+15551234567") return [{ answer: { outcome: "not_found" } }];
    return [
      {
        answer: {
          outcome: "found",
          id: CARLA,
          business_id: params[0],
          phone: "+15551234567",
          name: "Carla",
          last_address: "9 Oak Ave, Austin",
          job_count: 3,
          last_job_amount_cents: 18000,
        },
      },
    ];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const lookup = (payload: unknown, token: string | null) =>
    app.request("/v1/customers/lookup", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  const erase = (customerId: string, payload: unknown, token: string) =>
    app.request(`/v1/customers/${customerId}/erase`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  return { lookup, erase, db };
}

const carla = {
  id: CARLA,
  businessId: BUSINESS,
  phone: "+15551234567",
  name: "Carla",
  pastJobCount: 3,
  lastAddress: "9 Oak Ave, Austin",
  lastJobAmountCents: 18000,
};
const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/customers/lookup", () => {
  it('given an owner, when they look up "(555) 123-4567" and the customer was saved as "+15551234567", then they get 200 with the name, last address and past job count', async () => {
    const { lookup, db } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "(555) 123-4567" }, "olive");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ customer: carla });
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  it("Given an owner and a customer with a done job of 18000 cents, when they look up the phone, then they get 200 with lastJobAmountCents 18000 next to the past job count", async () => {
    const { lookup } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "olive");

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as {
      customer: { pastJobCount: number; lastJobAmountCents: number | null };
    };
    expect(customer).toMatchObject({ pastJobCount: 3, lastJobAmountCents: 18000 });
  });

  it("Given a customer with no done job, when the owner looks them up, then lastJobAmountCents is null", async () => {
    const { lookup } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5552223333" }, "olive");

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as {
      customer: Record<string, unknown> | null;
    };
    expect(customer).toHaveProperty("lastJobAmountCents", null);
    expect(customer).toMatchObject({ name: "Dan", pastJobCount: 2 });
  });

  it("Given a phone with no customer, when the owner looks it up, then the answer is still 200 with customer null", async () => {
    const { lookup } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5550000000" }, "olive");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ customer: null });
  });

  it("Given a tech, when they look up a customer, then the answer is 403 and no amount comes back", async () => {
    const { lookup, db } = setup();

    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "ann");

    expect(response.status).toBe(403);
    const body = await response.text();
    expect((JSON.parse(body) as ApiError).error.code).toBe("permission_denied");
    expect(body).not.toContain("18000");
    expect(body).not.toContain("lastJobAmountCents");
    expect(db.calls).toEqual([]);
  });

  it('given an owner, when they look up "5551234567", then the same customer comes back', async () => {
    const { lookup } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "olive");
    expect(await response.json()).toEqual({ customer: carla });
  });

  it("given a phone that is not a phone, when it is looked up, then the answer is 400", async () => {
    const { lookup, db } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "12" }, "olive");
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given a caller whose token still lists customer.view, when the database refuses the lookup with 42501, then they get 403 permission_denied and the answer does not show the database's message", async () => {
    const { lookup } = setup(true);
    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, "olive");
    expect(response.status).toBe(403);
    const error = await errorOf(response);
    expect(error.code).toBe("permission_denied");
    expect(JSON.stringify(error)).not.toContain("no customer.view");
  });

  it("given a business the caller is not in, when they look up a customer in it, then the answer is 404", async () => {
    const { lookup, db } = setup();
    const response = await lookup({ businessId: OTHER_BUSINESS, phone: "5551234567" }, "olive");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given no token, when a customer is looked up, then the answer is 401", async () => {
    const { lookup } = setup();
    const response = await lookup({ businessId: BUSINESS, phone: "5551234567" }, null);
    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });
});

describe("POST /v1/customers/{customerId}/erase", () => {
  it("Given a body without businessId or a customerId that is not a UUID, when the owner calls erase, then the answer is 400 validation_failed", async () => {
    const { erase, db } = setup();

    const noBusiness = await erase(CARLA, {}, "olive");
    const badId = await erase("not-a-uuid", { businessId: BUSINESS }, "olive");

    expect(noBusiness.status).toBe(400);
    expect((await errorOf(noBusiness)).code).toBe("validation_failed");
    expect(badId.status).toBe(400);
    expect((await errorOf(badId)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("Given a tech of the business, when they call erase, then the answer is 403 permission_denied and the customer is unchanged", async () => {
    const { erase, db } = setup();

    const response = await erase(CARLA, { businessId: BUSINESS }, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });
});
