import { describe, expect, it } from "vitest";
import { permissionKeySchema, readBusinessesClaim } from "./permissions";

describe("permission key schema", () => {
  it("accepts a known action and refuses an unknown one", () => {
    expect(permissionKeySchema.safeParse("job.close").success).toBe(true);
    expect(permissionKeySchema.safeParse("admin.everything").success).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-23-0651-calendar-customers (B503)
  it("Given editing a customer, when the actions are read, then it is its own action beside customer.view", () => {
    const edit = permissionKeySchema.safeParse("customer.edit");

    expect(edit.success).toBe(true);
  });
});

describe("readBusinessesClaim", () => {
  const A = "0193b6a0-7c00-7000-8000-00000000000a";

  it("Given a claim with a good business, when it is read, then its known actions are kept", () => {
    expect(readBusinessesClaim({ [A]: ["job.create", "customer.view"] })).toEqual({
      [A]: ["job.create", "customer.view"],
    });
  });

  it("Given bad business ids, unknown actions or a non-object claim, when it is read, then those are dropped", () => {
    expect(readBusinessesClaim({ "not-a-uuid": ["job.create"], [A]: ["admin.all", 7] })).toEqual({
      [A]: [],
    });
    expect(readBusinessesClaim(["job.create"])).toEqual({});
    expect(readBusinessesClaim(null)).toEqual({});
    expect(readBusinessesClaim(undefined)).toEqual({});
  });

  it("Given a __proto__ key, when it is read, then nothing reaches Object's prototype", () => {
    const read = readBusinessesClaim(JSON.parse('{"__proto__": ["job.create"]}'));
    expect(Object.keys(read)).toEqual([]);
    expect(({} as Record<string, unknown>).length).toBeUndefined();
  });
});
