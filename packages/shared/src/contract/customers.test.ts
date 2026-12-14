import { describe, expect, it } from "vitest";
import { apiRoutes, customerLookupSchema, customerSchema, lookupCustomer } from "../index";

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
