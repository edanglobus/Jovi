// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "A late job" (B957).
import { describe, expect, it } from "vitest";
import { runningLateText } from "./running-late-text";

describe("the text about a late tech", () => {
  it("Given a tech who left, then it says so, with first names", () => {
    expect(
      runningLateText({
        customerName: "Owen Clark",
        businessName: "Bright Home",
        techName: "Chris Lane",
        isOnTheWay: true,
      }),
    ).toBe(
      "Hi Owen, this is Bright Home. Chris is running late, and is on the way. Sorry for the wait.",
    );
  });

  it("Given no names, then none is made up", () => {
    const nobody = { customerName: null, businessName: null, techName: null, isOnTheWay: false };
    expect(runningLateText(nobody)).toBe(
      "Hi, Your technician is running late. Sorry for the wait.",
    );
  });
});
