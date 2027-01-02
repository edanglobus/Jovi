// Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md, "The keys that are on".
import { describe, expect, it } from "vitest";
import { addressTroubleOf, hasFeature } from "./index";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const businesses = [
  { id: A, name: "Key Pro", owner: true, features: ["emails" as const] },
  { id: B, name: "Bob Locks", owner: false, features: ["texts" as const] },
];

describe("hasFeature", () => {
  it("Given a key that is missing in that list, when a screen asks, then the feature is hidden", () => {
    expect(hasFeature(businesses, A, "emails")).toBe(true);
    expect(hasFeature(businesses, A, "texts")).toBe(false);
    expect(hasFeature(undefined, A, "emails")).toBe(false);
    expect(hasFeature([], A, "emails")).toBe(false);
    expect(hasFeature([{ id: A, name: "Key Pro", owner: true } as never], A, "emails")).toBe(false);
  });
});

// Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries
describe("addressTroubleOf", () => {
  it.each([
    ["address_search_off", "off"],
    ["feature_off", null],
    ["maps_unavailable", "failed"],
    ["rate_limited", "failed"],
    [null, "failed"],
  ])("Given a search refused with %s, then the field says %s", (code, trouble) => {
    expect(addressTroubleOf(code)).toBe(trouble);
  });
});
