// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (List, Invite, Permissions). Design:
// design/web/new-business-setup-team-and-roles (Team & roles, Invite person modal) and
// design/web/settings (Team & settings). The page's words and checks in plain .ts, tested in node.
// Assumed shape of `team.ts`:
// - teamBusiness(businesses) -> the first business id with `team.manage`, or null
// - teamRows(members) -> TeamRow[]: members only, in API order (B479: invites wait in their own table,
//   waiting-invites.dom.test.tsx). TeamRow = { key, name, under, share, status } (B348) where under is
//   the line under the name (null: none) and status is "Active" or "Disabled"
// The invite form checks moved to features/ui/invite.test.ts (B290).
import type { BusinessActions, TeamMember } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { searchTeam, teamBusiness, teamRows } from "./team";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

let next = 0;
const id = () => {
  next += 1;
  return `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`;
};

const member = (parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: id(),
  name: "Dani Levi",
  phone: "+13475550101",
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: 40,
  percentInUse: 40,
  openJobs: 0,
  loginEmail: null,
  notes: null,
  ...parts,
});

const owner = (parts: Partial<TeamMember> = {}) =>
  member({
    name: "Avi Cohen",
    phone: "+17185550100",
    roleKey: "owner",
    roleName: "Owner",
    manages: true,
    takesJobs: false,
    techPercent: null,
    percentInUse: 35,
    ...parts,
  });

describe("team list", () => {
  it("Given an owner, two active techs and one disabled tech, when the page shows, then the rows are the members in API order", () => {
    const members = [
      owner(),
      member({ name: "Mike Ortiz" }),
      member({ name: "Dani Levi" }),
      member({ name: "Sam Hill", active: false }),
    ];

    const rows = teamRows(members);

    expect(rows.map((row) => row.name)).toEqual([
      "Avi Cohen",
      "Mike Ortiz",
      "Dani Levi",
      "Sam Hill",
    ]);
  });

  it('Given a member, when the row shows, then it reads the name with the phone as "347-555-0101" under it and the status Active or Disabled; an owner has the role before the phone', () => {
    const active = member({ name: "Dani Levi", phone: "+13475550101" });
    const off = member({
      name: "Sam Hill",
      phone: "+13475550102",
      active: false,
    });

    const [one, two, boss] = teamRows([active, off, owner()]);

    expect(one).toMatchObject({
      name: "Dani Levi",
      under: "347-555-0101",
      status: "Active",
    });
    expect(two).toMatchObject({ name: "Sam Hill", status: "Disabled" });
    expect(boss).toMatchObject({ name: "Avi Cohen", under: "Owner · 718-555-0100" });
  });

  it("Given a member with no name, when the row shows, then the phone stands in the name's place", () => {
    const nameless = member({ name: null, phone: "+13475550109" });

    const [row] = teamRows([nameless]);

    expect(row).toMatchObject({ name: "347-555-0109", under: null });
  });

  it('Given a tech at 40%, when the row shows, then Share reads "40%"; given a tech who follows a 35% default, then it reads "35% · default"; given an owner, then it reads "No split"', () => {
    const own = member({ techPercent: 40, percentInUse: 40 });
    const follows = member({ techPercent: null, percentInUse: 35 });
    const boss = owner();

    const shares = teamRows([own, follows, boss]).map((row) => row.share);

    expect(shares).toEqual(["40%", "35% · default", "No split"]);
  });
});

// Spec: agent-os/specs/2026-12-26-0230-owner-no-split-words (B690), Web: Team.
describe("team list: an owner has no split", () => {
  it("Given the owner's row while she is turned off or has a set percent, then Share reads \"No split\"; a tech's row stays as it is", () => {
    const olive = [owner({ active: false }), owner({ takesJobs: true, techPercent: 35 })];
    const dani = member({ active: false, techPercent: 0, percentInUse: 0 });

    const shares = teamRows([...olive, dani]).map((row) => row.share);

    expect(shares).toEqual(["No split", "No split", "0%"]);
  });

  it('Given someone who manages but is no owner, then Share reads "—" as before', () => {
    const [row] = teamRows([owner({ roleKey: "dispatcher" })]);

    expect(row?.share).toBe("—");
  });
});

// B132 (spec 2026-12-15-0510-login-without-sms, choice 6): the phone is optional at sign up.
describe("team list without a contact phone", () => {
  it("Given an owner who signed up with no contact phone, when the row shows, then it reads their name over the role alone", () => {
    const [row] = teamRows([owner({ phone: null })]);

    expect(row).toMatchObject({ name: "Avi Cohen", under: "Owner" });
  });
});

describe("team permissions", () => {
  it("Given the owner of A and a tech of B, when the Team page opens, then every call carries A's id and nothing of B is asked", () => {
    // The tech business sorts first by id; the owner business is still the one shown.
    const TECH_FIRST = "0193b6a0-7c00-7000-8000-000000000001";

    const shown = teamBusiness({
      [TECH_FIRST]: ["job.accept", "job.close"],
      [A]: ["team.manage", "job.view_all"],
    });

    expect(shown).toBe(A);
  });

  it("Given a person with no business that grants `team.manage`, when they open `/team`, then nothing is asked and the page reads that the owner manages the team", () => {
    const tech: BusinessActions = { [A]: ["job.accept", "job.close"], [B]: ["job.view_all"] };

    const shown = teamBusiness(tech);

    expect(shown).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348, Team search).
describe("team search", () => {
  const lists = {
    members: [
      member({ name: "Dani 2", phone: "+13475550101", loginEmail: "dani@keys.example" }),
      member({ name: "Mike Ortiz", phone: "+13475550102" }),
      member({ name: "No Phone", phone: null }),
    ],
    invites: [],
    past: [],
  };
  const found = (text: string) => searchTeam(text, lists).members.map((one) => one.name);

  it.each([
    ["  ", ["Dani 2", "Mike Ortiz", "No Phone"]],
    ["347-555-0102", ["Mike Ortiz"]],
    ["+1 347", ["Dani 2", "Mike Ortiz"]],
    ["dani 2", ["Dani 2"]],
    ["KEYS.ex", ["Dani 2"]],
    ["-", []],
  ])("Given %j, then only who matches by name, phone or email shows", (text, names) => {
    expect(found(text)).toEqual(names);
  });
});
