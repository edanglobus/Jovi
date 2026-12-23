// Spec: agent-os/specs/2026-12-21-0300-invite-a-tech-phone (B38), the Me row, which opens Team since
// agent-os/specs/2026-12-23-1434-phone-team-invites (B480). The form's own lines are in invite-flow.test.ts.
import { describe, expect, it } from "vitest";
import { BUSINESS, OTHER_BUSINESS } from "./fake-team";
import { teamEntry } from "./team";

describe("Entry", () => {
  it("Given an owner on Me, then there is a Team row that opens Team for their first business by id; a tech with no `team.manage` has none", () => {
    const owner = teamEntry({
      [OTHER_BUSINESS]: ["team.manage", "job.create"],
      [BUSINESS]: ["team.manage", "job.create"],
    });
    const ownerOfOne = teamEntry({ [BUSINESS]: ["job.accept"], [OTHER_BUSINESS]: ["team.manage"] });
    const tech = teamEntry({ [BUSINESS]: ["job.accept", "balance.view_own"] });

    expect(owner).toEqual({ label: "Team", href: `/team/${BUSINESS}` });
    expect(ownerOfOne?.href).toBe(`/team/${OTHER_BUSINESS}`);
    expect(tech).toBeNull();
    expect(teamEntry({})).toBeNull();
  });
});
