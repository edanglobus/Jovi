// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B997): what More lists.
import { describe, expect, it } from "vitest";
import { type MoreAccess, moreRows } from "./more-rows";

const TECH: MoreAccess = {
  toCollect: null,
  customers: null,
  team: null,
  insights: null,
  schedule: null,
  history: null,
};
const OWNER: MoreAccess = {
  toCollect: "$1,240 to collect",
  customers: { count: "214" },
  team: { href: "/team/a", value: "3 techs" },
  insights: { href: "/insights", value: "$6,420 this month" },
  schedule: { href: "/my-schedule" },
  history: { href: "/history" },
};
const said = (access: MoreAccess) =>
  moreRows(access).map((rows) => rows.map(({ label, value }) => [label, value]));

describe("More", () => {
  it("Given an owner who works too, then Money is first, and each row says what is known", () => {
    expect(said(OWNER)).toEqual([
      [
        ["Money", "$1,240 to collect"],
        ["Customers", "214"],
        ["Team", "3 techs"],
        ["Insights", "$6,420 this month"],
      ],
      [
        ["My schedule", null],
        ["Past months", null],
      ],
    ]);
  });

  it("Given a tech, then only Money: no section they may not open, no empty card", () => {
    expect(said(TECH)).toEqual([[["Money", null]]]);
  });
});
