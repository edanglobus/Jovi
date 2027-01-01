// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Find, B911 and B934)
import { describe, expect, it } from "vitest";
import type { JobSearchPage } from "./contract/jobs";
import { findAsk, foundJobs, newCustomerOf } from "./find";

describe("findAsk", () => {
  it.each([
    ["g", null],
    [" gr ", "gr"],
    ["(718) 555-0142", "7185550142"],
    ["+1 718 555 0142", "7185550142"],
    ["1042", "1042"],
    [`#${1042}`, `#${1042}`],
    ["12", "12"],
    ["a".repeat(130), "a".repeat(100)],
    ["412 7th Ave", "412 7th Ave"],
  ])("Given %j, then %j is looked for", (typed, asked) => {
    expect(findAsk(typed)).toBe(asked);
  });
});

describe("foundJobs", () => {
  const page = (statuses: string[], jobs = statuses.length) =>
    ({
      items: statuses.map((status, index) => ({ id: String(index), status })),
      totals: [{ jobs }],
    }) as unknown as JobSearchPage;

  it("Given open and closed ones, newest first, then the open ones lead, the soonest first", () => {
    const { shown, more } = foundJobs(page(["done", "accepted", "canceled", "new"]));
    expect(shown.map(({ id }) => id)).toEqual(["3", "1", "0", "2"]);
    expect(more).toBe(0);
  });

  it("Given more than five fit, then five and how many more; nothing read yet, then none", () => {
    const { shown, more } = foundJobs(page(Array(6).fill("new"), 9));
    expect([shown.length, more]).toEqual([5, 4]);
    expect(foundJobs(undefined)).toEqual({ shown: [], more: 0 });
  });
});

describe("newCustomerOf", () => {
  it.each([
    [" zzz ", { field: "name", phone: null, name: "zzz", address: null }],
    ["202-555-0199", { field: "phone", phone: "202-555-0199", name: null, address: null }],
    ["12 Oak St", { field: "address", phone: null, name: null, address: "12 Oak St" }],
  ])("Given %s typed, then it goes in the field it belongs to", (typed, expected) => {
    expect(newCustomerOf(typed)).toEqual(expected);
  });
});
