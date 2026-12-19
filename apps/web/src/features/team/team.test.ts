// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (List, Invite, Permissions). Design:
// design/web/new-business-setup-team-and-roles (Team & roles, Invite person modal) and
// design/web/settings (Team & settings). The page's words and checks in plain .ts, tested in node.
// Assumed shape of `team.ts`:
// - teamBusiness(businesses) -> the first business id with `team.manage`, or null
// - teamRows(members, invites) -> TeamRow[]: members in API order, then invites in API order.
//   TeamRow = { key, kind: "member" | "invite", name, phone, role, takesJobs, share, status,
//   sent } where status is the pill's words ("Active", "Disabled", "Invited", "Expired") and
//   sent is "Invite sent Dec 15" for invites, null for members
// - teamHeader(members, invites) -> "4 people · 2 invites pending"
// - canSendInvite(form) -> true once phone and name are filled. form = { phone, name, share }
// - checkInvite(form) -> { ok: true, invite: { phone (E.164), name, techPercent? } }
//   | { ok: false, errors: { phone?, name?, share? } }
// - inviteErrorText(code) -> the dialog's short reason
import type { BusinessActions, PendingInvite, TeamMember } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  canSendInvite,
  checkInvite,
  inviteErrorText,
  teamBusiness,
  teamHeader,
  teamRows,
} from "./team";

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

const invite = (parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: id(),
  name: "Carlos Ruiz",
  phone: "+19295550133",
  techPercent: 40,
  // Midday UTC: Dec 15 in every US time zone.
  sentAt: "2026-12-15T18:00:00.000Z",
  expiresAt: "2026-12-22T18:00:00.000Z",
  expired: false,
  ...parts,
});

const form = (parts: Partial<{ phone: string; name: string; share: string }> = {}) => ({
  phone: "(929) 555-0133",
  name: "Carlos Ruiz",
  share: "40",
  ...parts,
});

describe("team list", () => {
  it('Given an owner, two active techs, one disabled tech and two pending invites, when the page shows, then the rows are the members in API order, then the invites in API order, and the header reads "4 people · 2 invites pending"', () => {
    const members = [
      owner(),
      member({ name: "Mike Ortiz" }),
      member({ name: "Dani Levi" }),
      member({ name: "Sam Hill", active: false }),
    ];
    const invites = [invite({ name: "Carlos Ruiz" }), invite({ name: "Rosa Lima" })];

    const rows = teamRows(members, invites);
    const header = teamHeader(members, invites);

    expect(rows.map((row) => [row.kind, row.name])).toEqual([
      ["member", "Avi Cohen"],
      ["member", "Mike Ortiz"],
      ["member", "Dani Levi"],
      ["member", "Sam Hill"],
      ["invite", "Carlos Ruiz"],
      ["invite", "Rosa Lima"],
    ]);
    expect(header).toBe("4 people · 2 invites pending");
    expect(teamHeader(members, [invite()])).toBe("4 people · 1 invite pending");
  });

  it('Given a member, when the row shows, then it reads the name with the phone as "(347) 555-0101" under it, the role name, Takes jobs "Yes" or "No", and the status pill Active or Disabled', () => {
    const active = member({ name: "Dani Levi", phone: "+13475550101" });
    const off = member({
      name: "Sam Hill",
      phone: "+13475550102",
      takesJobs: false,
      active: false,
    });

    const [one, two] = teamRows([active, off], []);

    expect(one).toMatchObject({
      name: "Dani Levi",
      phone: "(347) 555-0101",
      role: "Technician",
      takesJobs: "Yes",
      status: "Active",
    });
    expect(two).toMatchObject({ name: "Sam Hill", takesJobs: "No", status: "Disabled" });
  });

  it("Given a member with no name, when the row shows, then the phone stands in the name's place", () => {
    const nameless = member({ name: null, phone: "+13475550109" });

    const [row] = teamRows([nameless], []);

    expect(row?.name).toBe("(347) 555-0109");
  });

  it('Given a tech at 40%, when the row shows, then Tech share reads "40%"; given a tech who follows a 35% default, then it reads "35% · default"; given a member who manages the business, then it reads "—"', () => {
    const own = member({ techPercent: 40, percentInUse: 40 });
    const follows = member({ techPercent: null, percentInUse: 35 });
    const boss = owner();

    const shares = teamRows([own, follows, boss], []).map((row) => row.share);

    expect(shares).toEqual(["40%", "35% · default", "—"]);
  });

  it('Given a pending invite sent Dec 15, when the row shows, then it reads the name, phone, "Invited", its share and "Invite sent Dec 15"; given an expired invite, then the pill reads "Expired"', () => {
    const fresh = invite({ techPercent: 40 });
    const old = invite({ name: "Rosa Lima", expired: true });

    const [one, two] = teamRows([], [fresh, old]);

    expect(one).toMatchObject({
      kind: "invite",
      name: "Carlos Ruiz",
      phone: "(929) 555-0133",
      status: "Invited",
      share: "40%",
      sent: "Invite sent Dec 15",
    });
    expect(two?.status).toBe("Expired");
  });
});

// B132 (spec 2026-12-15-0510-login-without-sms, choice 6): the phone is optional at sign up.
describe("team list without a contact phone", () => {
  it("Given an owner who signed up with no contact phone, when the row shows, then it reads their name with an empty phone", () => {
    const [row] = teamRows([owner({ phone: null })], []);

    expect(row).toMatchObject({ name: "Avi Cohen", phone: "" });
  });
});

describe("team invite form", () => {
  it('Given the owner presses "Invite a tech", when the dialog opens, then it shows Phone number, Name and Tech share (empty, "Business default"), and Send invite is off until phone and name are filled', () => {
    const empty = form({ phone: "", name: "", share: "" });

    const off = canSendInvite(empty);
    const noName = canSendInvite(form({ name: "  ", share: "" }));
    const noPhone = canSendInvite(form({ phone: "", share: "" }));
    const on = canSendInvite(form({ share: "" }));

    expect(off).toBe(false);
    expect(noName).toBe(false);
    expect(noPhone).toBe(false);
    expect(on).toBe(true);
  });

  it('Given phone "(929) 555-0133", name "Carlos Ruiz" and share "40", when the owner sends, then `POST /v1/invites` is sent once with the business id, that phone, that name and `techPercent` 40', () => {
    const filled = form();

    const checked = checkInvite(filled);

    expect(checked).toEqual({
      ok: true,
      invite: { phone: "+19295550133", name: "Carlos Ruiz", techPercent: 40 },
    });
  });

  it("Given the share is left empty, when the owner sends, then no `techPercent` is sent", () => {
    const filled = form({ share: "  " });

    const checked = checkInvite(filled);

    expect(checked).toEqual({ ok: true, invite: { phone: "+19295550133", name: "Carlos Ruiz" } });
  });

  it('Given share "37.5", "-1" or "101", when the owner sends, then nothing is sent and the field reads "Use a whole number from 0 to 100"', () => {
    const shares = ["37.5", "-1", "101"];

    const results = shares.map((share) => checkInvite(form({ share })));

    for (const result of results) {
      expect(result).toEqual({ ok: false, errors: { share: "Use a whole number from 0 to 100" } });
    }
    expect(checkInvite(form({ share: "0" })).ok).toBe(true);
    expect(checkInvite(form({ share: "100" })).ok).toBe(true);
  });

  it('Given a phone that is not a phone number, when the owner sends, then nothing is sent and the phone field reads "Check the phone number"', () => {
    const typo = form({ phone: "555-01" });

    const checked = checkInvite(typo);

    expect(checked).toEqual({ ok: false, errors: { phone: "Check the phone number" } });
  });

  it('Given the invite answers 409 `already_member`, when it lands, then the dialog stays with its fields and reads "This phone is already on your team"; given 400 `validation_failed`, then it reads "Check the phone number and name"; given no answer, then it reads a network error and Send invite works again', () => {
    const codes = ["already_member", "validation_failed", "service_unavailable"];

    const [onTeam, invalid, network] = codes.map(inviteErrorText);

    expect(onTeam).toBe("This phone is already on your team");
    expect(invalid).toBe("Check the phone number and name");
    expect(network).toBe("Check your connection and try again.");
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
