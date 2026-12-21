// B195: the next settle-up date, read in the business time zone.
// Spec: agent-os/specs/2026-12-21-0630-settle-up-day
import { describe, expect, it } from "vitest";
import { nextSettleUpOn } from "./calendar";

const NY = "America/New_York";

describe("nextSettleUpOn (B195)", () => {
  it("Given Monday Dec 21 and Friday, when asked, then it is Fri Dec 25", () => {
    expect(nextSettleUpOn(5, new Date("2026-12-21T15:00:00Z"), NY)).toBe("2026-12-25");
  });

  it("Given Monday Dec 21 and Monday, when asked, then today counts", () => {
    expect(nextSettleUpOn(1, new Date("2026-12-21T15:00:00Z"), NY)).toBe("2026-12-21");
  });

  it("Given Friday 23:30 in New York (Saturday in UTC), when asked for Friday, then the zone decides", () => {
    expect(nextSettleUpOn(5, new Date("2026-12-26T04:30:00Z"), NY)).toBe("2026-12-25");
  });

  it("Given Saturday 23:59 in New York, when asked for Sunday, then it is the next day", () => {
    expect(nextSettleUpOn(0, new Date("2026-12-27T04:59:00Z"), NY)).toBe("2026-12-27");
  });
});
