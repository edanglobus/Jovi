// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Phone job rows): a board job
// keeps the tech id of a person erased in Key Pro; the API answers the name as null.
import { describe, expect, it } from "vitest";
import { A, at, board, DANI, james, kevins, lindas, me, roles, viewOf } from "./fake-board";
import { jobActions } from "./job-actions";

const erased = { techId: DANI, techName: null };

describe("Removed person on the phone board", () => {
  it('Given a board job with Dani\'s tech id and a null name, when Olivia reads its lines and job actions, then they name "Removed person"', async () => {
    const { needsYouCard } = await import("./needs-you");
    const { laterCard } = await import("./techs");
    const late = {
      reason: "late",
      job: { ...james, ...erased },
      lateSince: at("09:00"),
      techPhone: null,
    } as const;

    const lateLine = needsYouCard(board({ needsYou: [late] }), viewOf()).rows[0]?.line;
    const laterLine = laterCard(board({ today: [{ ...lindas, ...erased }] }), viewOf()).rows[0]
      ?.line;
    const actions = jobActions(late.job, A, roles(), me);

    expect(lateLine).toBe("Removed person is 41 min late");
    expect(laterLine).toBe("1:30 PM, Removed person");
    expect(actions?.title).toBe("Rekey · Removed person");
  });

  it("Given a board job with no tech id, when Olivia reads it, then it still shows its no-tech words", async () => {
    const { needsYouCard } = await import("./needs-you");
    const noTech = { reason: "no_tech", job: kevins } as const;

    const line = needsYouCard(board({ needsYou: [noTech] }), viewOf()).rows[0]?.line;
    const actions = jobActions(kevins, A, roles(), me);

    expect(line).toBe("3:00 PM, not sent to anyone yet");
    expect(actions?.title).toBe("Car key");
  });
});
