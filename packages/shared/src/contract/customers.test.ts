import { describe, expect, it } from "vitest";
import { apiRoutes, lookupCustomer } from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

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

  it("given the API routes, when they are listed, then the lookup is a POST so the phone stays out of URLs", () => {
    expect(apiRoutes).toContain(lookupCustomer);
    expect(lookupCustomer.method).toBe("post");
    expect(lookupCustomer.access).toBe("customer.view");
  });
});
