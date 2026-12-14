import { describe, expect, it } from "vitest";
import { createBusiness, createInvite, inviteSchema, isTimeZone, joinInvite } from "../index";

const body = {
  id: "0193b6a0-7c00-7000-8000-00000000000a",
  name: " Key Pro ",
  timeZone: "America/New_York",
  tradePack: "locksmith",
};

describe("createBusiness contract", () => {
  it("given no default tech percent in the body, when it is parsed, then it is 35 and the name is trimmed", () => {
    expect(createBusiness.body.parse(body)).toMatchObject({
      name: "Key Pro",
      defaultTechPercent: 35,
    });
  });

  it("given a time zone that does not exist, when the body is parsed, then it fails", () => {
    expect(isTimeZone("America/New_York")).toBe(true);
    expect(isTimeZone("Mars/Base")).toBe(false);
    expect(isTimeZone("")).toBe(false);
    expect(isTimeZone("+05:00")).toBe(false);
    expect(createBusiness.body.safeParse({ ...body, timeZone: "Mars/Base" }).success).toBe(false);
  });

  it("given an empty name or a percent above 100, when the body is parsed, then it fails", () => {
    expect(createBusiness.body.safeParse({ ...body, name: "  " }).success).toBe(false);
    expect(createBusiness.body.safeParse({ ...body, defaultTechPercent: 101 }).success).toBe(false);
    expect(createBusiness.body.safeParse({ ...body, defaultTechPercent: 35.5 }).success).toBe(
      false,
    );
  });

  it("given the contract, when its errors are read, then a person over the business cap gets 409 business_limit_reached", () => {
    expect(createBusiness.errors).toContainEqual(
      expect.objectContaining({ status: 409, code: "business_limit_reached" }),
    );
  });
});

describe("invite contracts", () => {
  const invite = { businessId: body.id, phone: "(555) 123-4567", name: " Ann " };

  it("given a phone typed as (555) 123-4567, when the invite body is parsed, then the phone is E.164 and the name is trimmed", () => {
    expect(createInvite.body.parse(invite)).toEqual({
      businessId: body.id,
      phone: "+15551234567",
      name: "Ann",
    });
  });

  it("given a phone that is not a phone, or a percent above 100, when the invite body is parsed, then it fails", () => {
    expect(createInvite.body.safeParse({ ...invite, phone: "12" }).success).toBe(false);
    expect(createInvite.body.safeParse({ ...invite, techPercent: 101 }).success).toBe(false);
    expect(createInvite.body.safeParse({ ...invite, techPercent: 35.5 }).success).toBe(false);
  });

  it("given a token too short to be one of ours, when the join body is parsed, then it fails", () => {
    expect(joinInvite.body.safeParse({ token: "abc" }).success).toBe(false);
    expect(joinInvite.body.safeParse({ token: "a".repeat(43) }).success).toBe(true);
  });

  it("given the join route, when its errors are read, then 429 rate_limited is listed (B52)", () => {
    expect(joinInvite.errors.map((e) => `${e.status} ${e.code}`)).toContain("429 rate_limited");
  });
});

describe("createInvite answer (B45)", () => {
  it("given the invite answer, when its fields are listed, then it has only the invite's own fields and nothing about an account", () => {
    expect(Object.keys(createInvite.response.schema.shape).sort()).toEqual(["invite", "token"]);
    expect(Object.keys(inviteSchema.shape).sort()).toEqual([
      "businessId",
      "expiresAt",
      "id",
      "name",
      "phone",
      "techPercent",
    ]);
  });

  it("given the contract, when its errors are read, then a phone another person holds gets 409 phone_taken", () => {
    expect(createBusiness.errors).toContainEqual(
      expect.objectContaining({ status: 409, code: "phone_taken" }),
    );
  });
});
