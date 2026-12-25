// Edit a customer (B503). Spec: agent-os/specs/2026-12-23-0651-calendar-customers
// The rules on saved rows are the database's (supabase/tests/edit_customer.sql,
// customer-edit.routes.db.test.ts). Here: who gets in, what is asked of the database, the answer.
import type { ApiError, CustomerCard, PermissionKey } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused, type FakeDbCall } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { errorTextWithoutId } from "../../../../platform/testing";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";
const MISSING = "0193b6a0-7c00-7000-8000-0000000000e9";
const TAKEN_PHONE = "+15552223333";
const REQUEST_ID = "0193b6a0-7c00-4000-8000-0000000000f1";

const caller = (userId: string, business: string, actions: string[]): Caller => ({
  userId,
  businesses: { [business]: actions as PermissionKey[] },
});
const callers: Record<string, Caller> = {
  olive: caller(OLIVE, BUSINESS, ["customer.view", "customer.edit"]),
  ann: caller("0193b6a0-7c00-7000-8000-0000000000a1", BUSINESS, [
    "job.accept",
    "job.update_status",
    "job.close",
    "job.add_own",
  ]),
  // Sees customers, may not change them.
  vic: caller("0193b6a0-7c00-7000-8000-0000000000a2", BUSINESS, ["customer.view"]),
  // May change customers but not see them: the answer is the whole customer.
  eli: caller("0193b6a0-7c00-7000-8000-0000000000a3", BUSINESS, ["customer.edit"]),
  bob: caller("0193b6a0-7c00-7000-8000-0000000000b0", OTHER_BUSINESS, [
    "customer.view",
    "customer.edit",
  ]),
};

/** The changes the API sent, as text or as an object. */
const changesOf = (call: FakeDbCall | undefined) => {
  const sent = call?.params[2];
  return typeof sent === "string" ? JSON.parse(sent) : sent;
};

/** Answers like customers.edit: Carla is there, TAKEN_PHONE is another customer's. */
function setup(refuse = false) {
  const db = createFakeDb((text, params) => {
    if (!text.includes("customers.edit(")) return [];
    if (refuse) throw dbRefused("secret database words");
    if (params[1] !== CARLA) return [{ answer: { outcome: "not_found" } }];
    const changes = changesOf({ userId: "", text, params });
    if (changes.phone === TAKEN_PHONE) return [{ answer: { outcome: "phone_taken" } }];
    return [
      {
        answer: {
          outcome: "edited",
          id: CARLA,
          business_id: params[0],
          phone: "+15551234567",
          name: "Carla",
          last_address: "9 Oak Ave, Austin",
          email: null,
          company: null,
          properties: [],
          job_count: 3,
          spent_cents: 18000,
          last_job: { start: "2026-12-11T16:00:00+00:00", job_type: "Lockout" },
          created_at: "2026-03-05T16:00:00+00:00",
          email_added_by: null,
          ...changes,
        },
      },
    ];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const edit = (body: unknown, token: string | null = "olive", customerId = CARLA) =>
    app.request(`/v1/customers/${customerId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-request-id": REQUEST_ID,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  return { edit, db };
}

const codeOf = async (response: Response) => ((await response.json()) as ApiError).error.code;

describe("PATCH /v1/customers/{customerId}", () => {
  it("Given an owner, when they edit a name, phone, email or address, then it is saved and the answer is the customer card", async () => {
    const { edit, db } = setup();

    const response = await edit({
      businessId: BUSINESS,
      name: " Carla Ruiz ",
      phone: "(555) 987-6543",
      email: "Carla@Example.com",
      lastAddress: "7 New St, Austin",
    });

    expect(response.status).toBe(200);
    const { customer } = (await response.json()) as { customer: CustomerCard };
    expect(customer).toEqual({
      id: CARLA,
      businessId: BUSINESS,
      phone: "+15559876543",
      name: "Carla Ruiz",
      lastAddress: "7 New St, Austin",
      email: "carla@example.com",
      company: null,
      properties: [],
      pastJobCount: 3,
      spentCents: 18000,
      lastJob: { start: "2026-12-11T16:00:00.000Z", jobType: "Lockout" },
      createdAt: "2026-03-05T16:00:00.000Z",
      emailAddedBy: null,
    });
    expect(db.calls[0]?.userId).toBe(OLIVE);
    expect(db.calls[0]?.params.slice(0, 2)).toEqual([BUSINESS, CARLA]);
  });

  it("Given an edit with only an email, when it is saved, then only the email is sent to the database", async () => {
    const { edit, db } = setup();

    const response = await edit({ businessId: BUSINESS, email: "carla@example.com" });

    expect(response.status).toBe(200);
    expect(changesOf(db.calls[0])).toEqual({ email: "carla@example.com" });
  });

  it("Given a name that was emptied, when it is saved, then the name is cleared", async () => {
    const { edit, db } = setup();

    const byNull = await edit({ businessId: BUSINESS, name: null });
    const byBlank = await edit({ businessId: BUSINESS, name: "  ", lastAddress: "" });

    expect([byNull.status, byBlank.status]).toEqual([200, 200]);
    expect(changesOf(db.calls[0])).toEqual({ name: null });
    // The database clears a blank text as it clears null.
    const blank = changesOf(db.calls[1]);
    expect([blank.name || null, blank.last_address || null]).toEqual([null, null]);
    expect(Object.keys(blank).sort()).toEqual(["last_address", "name"]);
  });

  it("Given a phone another customer of the business has, when it is saved, then the answer is 409 customer_phone_taken and does not say who has it", async () => {
    const { edit } = setup();

    const response = await edit({ businessId: BUSINESS, phone: "555-222-3333" });

    expect(response.status).toBe(409);
    const text = await errorTextWithoutId(response, REQUEST_ID);
    expect((JSON.parse(text) as ApiError).error.code).toBe("customer_phone_taken");
    expect(text).not.toContain("5552223333");
  });

  it("Given a tech, when they edit a customer, then they are refused with the same answer for a phone that is known and one that is not", async () => {
    const { edit, db } = setup();

    const known = await edit({ businessId: BUSINESS, phone: TAKEN_PHONE }, "ann");
    const unknown = await edit({ businessId: BUSINESS, phone: "+15550001111" }, "ann");

    expect([known.status, unknown.status]).toEqual([403, 403]);
    const text = await errorTextWithoutId(known, REQUEST_ID);
    expect((JSON.parse(text) as ApiError).error.code).toBe("permission_denied");
    expect(await errorTextWithoutId(unknown, REQUEST_ID)).toBe(text);
    expect(db.calls).toEqual([]);
  });

  it("Given a person with only one of customer.edit and customer.view, when they edit a customer, then the answer is 403 and the database is not asked", async () => {
    const { edit, db } = setup();

    const viewOnly = await edit({ businessId: BUSINESS, name: "X" }, "vic");
    const editOnly = await edit({ businessId: BUSINESS, name: "X" }, "eli");

    expect([viewOnly.status, editOnly.status]).toEqual([403, 403]);
    expect(await codeOf(editOnly)).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given an owner of another business, when they edit a customer, then the answer is 404 and the database is not asked", async () => {
    const { edit, db } = setup();

    const other = await edit({ businessId: BUSINESS, name: "X" }, "bob");
    const askedForOther = db.calls.length;
    const own = await edit({ businessId: OTHER_BUSINESS, name: "X" }, "bob");

    expect(own.status).toBe(200);
    expect(other.status).toBe(404);
    expect(await codeOf(other)).toBe("not_found");
    expect(askedForOther).toBe(0);
  });

  it("Given a customer that is not in the business, or was erased, when the owner edits them, then the answer is 404", async () => {
    const { edit, db } = setup();

    const response = await edit({ businessId: BUSINESS, name: "X" }, "olive", MISSING);

    expect(response.status).toBe(404);
    expect(await codeOf(response)).toBe("not_found");
    expect(db.calls).toHaveLength(1);
  });

  it.each([
    ["no field to change", { businessId: BUSINESS }],
    ["no businessId", { name: "X" }],
    ["an emptied phone", { businessId: BUSINESS, phone: null }],
    ["a phone that is not a phone", { businessId: BUSINESS, phone: "12" }],
    ["an email that is not an email", { businessId: BUSINESS, email: "carla" }],
  ])(
    "Given %s, when the owner edits a customer, then the answer is 400 and nothing is saved",
    async (_, body) => {
      const { edit, db } = setup();

      const response = await edit(body);

      expect(response.status).toBe(400);
      expect(await codeOf(response)).toBe("validation_failed");
      expect(db.calls).toEqual([]);
    },
  );

  it("Given a caller whose token still lists customer.edit, when the database refuses, then the answer is 403 and does not show the database's message", async () => {
    const { edit } = setup(true);

    const response = await edit({ businessId: BUSINESS, name: "X" });

    const text = await response.text();
    expect(response.status).toBe(403);
    expect((JSON.parse(text) as ApiError).error.code).toBe("permission_denied");
    expect(text).not.toContain("secret database words");
  });
});
