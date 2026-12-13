import { describe, expect, it } from "vitest";
import { createBusiness, isTimeZone } from "../index";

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
});
