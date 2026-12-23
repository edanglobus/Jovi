// Spec: agent-os/specs/2026-12-19-1245-setup-own-business (B291). Which business setup steps 2
// and 3 act on: the `businessId` search kept only as a uuid, then picked from the token.
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { setupBusiness, setupReadySearch, setupSearch } from "./setup-steps";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const C = "0193b6a0-7c00-7000-8000-00000000000c";
const OWNER: BusinessActions[string] = [
  "business.manage",
  "job.create",
  "job.view_all",
  "team.manage",
];
const TECH: BusinessActions[string] = ["job.create"];

describe("setupSearch (B291)", () => {
  it("Given `businessId` is a uuid, when the search is read, then it is kept", () => {
    const search = { businessId: B };

    const read = setupSearch(search);

    expect(read).toEqual({ businessId: B });
  });

  it.each([
    ["not a uuid", { businessId: "not-a-uuid" }],
    ["a number", { businessId: 7 }],
    ["missing", {}],
  ] as [string, Record<string, unknown>][])(
    "Given `businessId` is %s, when the search is read, then it is treated as missing",
    (_case, search) => {
      const read = setupSearch(search);

      expect(read).toEqual({});
    },
  );
});

describe("setupBusiness (B291)", () => {
  it("Given a token with `business.manage` in A and B (A's id lower) and B wanted, when the business is picked, then it is B, never A", () => {
    const businesses = { [A]: OWNER, [B]: OWNER };

    const picked = setupBusiness(businesses, B, "business.manage");

    expect(picked).toBe(B);
  });

  it("Given a token with `team.manage` in A and B (A's id lower) and B wanted, when the business is picked, then it is B, never A", () => {
    const businesses = { [A]: OWNER, [B]: OWNER };

    const picked = setupBusiness(businesses, B, "team.manage");

    expect(picked).toBe(B);
  });

  it.each([
    ["not in the token", { [A]: OWNER }, C],
    ["in the token without the action", { [A]: OWNER, [B]: TECH }, B],
  ] as [string, BusinessActions, string][])(
    "Given `businessId` names a business %s, when the business is picked, then it is none (no fallback to another business)",
    (_case, businesses, wanted) => {
      const picked = setupBusiness(businesses, wanted, "business.manage");

      expect(picked).toBeNull();
    },
  );

  it("Given no `businessId` and exactly one business with the action, when the business is picked, then it is that business", () => {
    const businesses = { [A]: TECH, [B]: OWNER };

    const picked = setupBusiness(businesses, undefined, "team.manage");

    expect(picked).toBe(B);
  });

  it("Given no `businessId` and two businesses with the action, when the business is picked, then it is none", () => {
    const businesses = { [A]: OWNER, [B]: OWNER };

    const picked = setupBusiness(businesses, undefined, "business.manage");

    expect(picked).toBeNull();
  });

  it("Given no `businessId` and no business with the action, when the business is picked, then it is none", () => {
    const businesses = { [A]: TECH };

    const picked = setupBusiness(businesses, undefined, "business.manage");

    expect(picked).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-19-1330-shared-is-uuid (B292): same behaviour with the shared `isUuid`.
describe("setupSearch uuid (B292)", () => {
  it('Given a setup search with an uppercase v4 uuid as `businessId`, when `setupSearch` reads it, then it keeps it in lower case, as the token has it (B322); given "not-a-uuid" or a number, then `businessId` is dropped', () => {
    const upper = "3F2B8C4E-9A1D-4E6F-8B2A-5C7D9E0F1A2B";

    const kept = setupSearch({ businessId: upper });
    const bad = [setupSearch({ businessId: "not-a-uuid" }), setupSearch({ businessId: 42 })];

    expect(kept).toEqual({ businessId: upper.toLowerCase() });
    expect(bad).toEqual([{}, {}]);
  });
});

// Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
describe("setupReadySearch (B537)", () => {
  it("Given an old link to Ready with `alone=true`, when the search is read, then only the business is kept", () => {
    const read = setupReadySearch({ businessId: A, alone: true });

    expect(read).toEqual({ businessId: A });
  });
});

// Spec: agent-os/specs/2026-12-23-1430-web-setup-last-steps
describe("step count (B472)", () => {
  it("Given the web's setup, then it has five steps", async () => {
    const steps = (await import("./setup-steps")) as Record<string, unknown>;

    expect(steps.SETUP_STEP_COUNT).toBe(5);
  });
});
