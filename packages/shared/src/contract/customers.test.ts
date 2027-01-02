import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  customerCardSchema,
  customerListItemSchema,
  customerLookupSchema,
  customerSchema,
  editCustomer,
  getJobWork,
  lookupCustomer,
  searchCustomers,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000e1";

describe("lookupCustomer contract", () => {
  it('given phones typed as "(555) 123-4567" and "5551234567", when the body is parsed, then both are the same E.164 phone', () => {
    const typed = lookupCustomer.body.parse({ businessId: BUSINESS, phone: "(555) 123-4567" });
    const digits = lookupCustomer.body.parse({ businessId: BUSINESS, phone: "5551234567" });
    expect(typed).toEqual({ businessId: BUSINESS, phone: "+15551234567" });
    expect(digits.phone).toBe(typed.phone);
  });

  it("given a phone that is not a phone, when the body is parsed, then it fails", () => {
    expect(lookupCustomer.body.safeParse({ businessId: BUSINESS, phone: "12" }).success).toBe(
      false,
    );
  });

  it("given no customer, when the answer is parsed, then customer null is allowed", () => {
    expect(lookupCustomer.response.schema.parse({ customer: null })).toEqual({ customer: null });
  });

  it("given a found customer with lastJobAmountCents 18000, when the answer is parsed, then the amount is kept next to the past job count", () => {
    const answer = {
      customer: {
        id: CARLA,
        businessId: BUSINESS,
        phone: "+15551234567",
        name: "Carla",
        pastJobCount: 3,
        lastAddress: null,
        email: null,
        company: null,
        properties: [],
        lastJobAmountCents: 18000,
      },
    };

    const parsed = lookupCustomer.response.schema.parse(answer);

    expect(parsed).toEqual(answer);
  });

  it("given a customer with no done job, when the lookup answer is parsed, then lastJobAmountCents null is allowed and a negative amount is not", () => {
    const carla = {
      id: CARLA,
      businessId: BUSINESS,
      phone: "+15551234567",
      name: "Carla",
      pastJobCount: 2,
      lastAddress: null,
      email: null,
      company: null,
      properties: [],
    };

    const noDoneJob = customerLookupSchema.safeParse({ ...carla, lastJobAmountCents: null });
    const negative = customerLookupSchema.safeParse({ ...carla, lastJobAmountCents: -1 });

    expect(noDoneJob.success).toBe(true);
    expect(negative.success).toBe(false);
    expect(Object.keys(customerSchema.shape)).not.toContain("lastJobAmountCents");
  });

  it("given the API routes, when they are listed, then the lookup is a POST so the phone stays out of URLs", () => {
    expect(apiRoutes).toContain(lookupCustomer);
    expect(lookupCustomer.method).toBe("post");
    expect(lookupCustomer.access).toBe("customer.view");
  });
});

// Spec: agent-os/specs/2026-12-15-0555-web-customers (B105). Two nullable list fields, nothing else.
describe("searchCustomers contract (B105)", () => {
  it("Given the change, when the contract is read, then `searchCustomers` path, access, body and errors are unchanged and `openapi.yaml` matches it", () => {
    const openapi = readFileSync(
      new URL("../../../../apps/api/openapi.yaml", import.meta.url),
      "utf8",
    );
    const item = {
      id: CARLA,
      businessId: BUSINESS,
      name: null,
      company: null,
      phone: "+15551234567",
      pastJobCount: 0,
      spentCents: 0,
    };

    const empty = customerListItemSchema.safeParse({ ...item, lastAddress: null, lastJob: null });
    const full = customerListItemSchema.safeParse({
      ...item,
      lastAddress: "2100 Ross Ave",
      lastJob: { start: "2026-12-15T16:00:00.000Z", jobType: "Rekey" },
    });
    const without = customerListItemSchema.safeParse(item);

    expect(apiRoutes).toContain(searchCustomers);
    expect([searchCustomers.method, searchCustomers.path, searchCustomers.access]).toEqual([
      "post",
      "/v1/customers/search",
      "signed_in",
    ]);
    // B580 adds `order`, optional: left out, the list is as before.
    expect(Object.keys(searchCustomers.body.shape).sort()).toEqual(
      ["businessId", "cursor", "filters", "limit", "order", "q"].sort(),
    );
    expect(searchCustomers.errors.map((e) => `${e.status} ${e.code}`)).toEqual([
      "400 validation_failed",
      "403 permission_denied",
      "404 not_found",
    ]);
    expect(empty.success).toBe(true);
    expect(full.success).toBe(true);
    expect(without.success).toBe(false);
    expect(openapi).toContain("lastAddress");
    expect(openapi).toContain("lastJob");
  });
});

// Spec: agent-os/specs/2026-12-15-1700-customer-email (B124). Email on the customer card.
describe("customer email in customerSchema (B124)", () => {
  const carla = {
    id: CARLA,
    businessId: BUSINESS,
    phone: "+15551234567",
    name: "Carla",
    company: null,
    properties: [],
    pastJobCount: 2,
    lastAddress: null,
  };

  it("Given a customer answer without email, when it is checked against customerSchema, then it is refused (email is required, may be null)", () => {
    const withoutEmail = carla;

    const missing = customerSchema.safeParse(withoutEmail);
    const nullEmail = customerSchema.safeParse({ ...carla, email: null });
    const saved = customerSchema.safeParse({ ...carla, email: "carla@example.com" });

    expect(missing.error?.issues.map((issue) => issue.path.join("."))).toEqual(["email"]);
    expect(nullEmail.data).toMatchObject({ email: null });
    expect(saved.data).toMatchObject({ email: "carla@example.com" });
  });
});

// Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by (B596)
describe("emailAddedBy on the customer card (B596)", () => {
  it("Given a card with no `emailAddedBy` (an older API), then the contract still takes it; given one, then it is kept", () => {
    const older = {
      id: CARLA,
      businessId: BUSINESS,
      phone: "+15551234567",
      name: "Carla",
      company: null,
      properties: [],
      pastJobCount: 2,
      lastAddress: null,
      email: "carla@example.com",
      spentCents: 0,
      lastJob: null,
      createdAt: "2026-12-15T16:00:00.000Z",
    };
    const cards = [
      older,
      { ...older, emailAddedBy: null },
      { ...older, emailAddedBy: { name: null } },
      { ...older, emailAddedBy: { name: "Dani Reyes" } },
    ];

    const parsed = cards.map((card) => customerCardSchema.safeParse(card).data);

    expect(parsed).toEqual(cards);
    expect(Object.keys(customerSchema.shape)).not.toContain("emailAddedBy");
  });
});

// Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133, #310)
describe("getJobWork customer email contract", () => {
  it("Given a getJobWork answer whose customer has email null, when it is checked, then it is accepted", () => {
    const customer = { name: "Dana", phone: "+15551234567", email: null };

    const parsed = getJobWork.response.schema.shape.customer.safeParse(customer);

    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual(customer);
  });

  it("Given a getJobWork answer whose customer has no email key, when it is checked, then it is refused", () => {
    const customer = { name: "Dana", phone: "+15551234567" };

    const parsed = getJobWork.response.schema.shape.customer.safeParse(customer);

    expect(parsed.success).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-23-0651-calendar-customers (B503)
describe("editCustomer contract (B503)", () => {
  const edit = (fields: Record<string, unknown>) =>
    editCustomer.body.safeParse({ businessId: BUSINESS, ...fields });

  it("Given the API routes, when they are listed, then editCustomer is a PATCH with its own action and answers the customer card", () => {
    expect(apiRoutes.map((route) => route.id)).toContain("editCustomer");
    expect([editCustomer.method, editCustomer.path, editCustomer.access]).toEqual([
      "patch",
      "/v1/customers/{customerId}",
      "customer.edit",
    ]);
    expect(editCustomer.response.status).toBe(200);
    expect(editCustomer.response.schema.shape.customer).toBe(customerCardSchema);
    expect(editCustomer.errors.map((e) => `${e.status} ${e.code}`)).toEqual(
      expect.arrayContaining(["404 not_found", "409 customer_phone_taken"]),
    );
  });

  it("Given a name, phone, email and address, when the body is parsed, then the phone is E.164, the email lower case and the rest trimmed", () => {
    const parsed = edit({
      name: "  Carla Ruiz ",
      phone: "(555) 123-4567",
      email: " Carla@Example.com ",
      lastAddress: " 9 Oak Ave ",
    });

    expect(parsed.data).toEqual({
      businessId: BUSINESS,
      name: "Carla Ruiz",
      phone: "+15551234567",
      email: "carla@example.com",
      lastAddress: "9 Oak Ave",
    });
  });

  it("Given only one field, when the body is parsed, then no other field is added", () => {
    const parsed = edit({ name: "Carla" });

    expect(parsed.data).toEqual({ businessId: BUSINESS, name: "Carla" });
  });

  it("Given a name, email or address that is null, when the body is parsed, then it is taken (null clears it)", () => {
    const parsed = edit({ name: null, email: null, lastAddress: null });

    expect(parsed.data).toEqual({
      businessId: BUSINESS,
      name: null,
      email: null,
      lastAddress: null,
    });
  });

  it.each([
    ["no field to change", {}],
    ["a phone that is null", { phone: null }],
    ["a blank phone", { phone: " " }],
    ["a phone that is not a phone", { phone: "12" }],
    ["an email that is not an email", { email: "carla" }],
    ["a name over 80 characters", { name: "a".repeat(81) }],
    ["an address over 300 characters", { lastAddress: "a".repeat(301) }],
    ["a name with a NUL", { name: "Car\u0000la" }],
    ["a name with a new line", { name: "Carla\nRuiz" }],
    ["an address with a NUL", { lastAddress: "9 Oak\u0000 Ave" }],
    ["a company over 80 characters", { company: "a".repeat(81) }],
    ["a property with no address", { properties: [{ label: "Building A", address: " " }] }],
    [
      "more than 100 properties",
      { properties: Array.from({ length: 101 }, () => ({ label: null, address: "1 Main St" })) },
    ],
    ["an address with a control character", { lastAddress: "9 Oak\u009f Ave" }],
  ])("Given %s, when the body is parsed, then it is refused", (_, fields) => {
    const good = edit({ name: "a".repeat(80), lastAddress: "a".repeat(300) });
    const bad = edit(fields);

    expect(good.success).toBe(true);
    expect(bad.success).toBe(false);
  });
});
