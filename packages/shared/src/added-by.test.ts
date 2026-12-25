// Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B438), "Who added it".
import { describe, expect, it } from "vitest";
import { addedByTech, type JobDetail } from "./index";

type Entry = JobDetail["timeline"][number];
const AT = "2026-12-22T20:10:00.000Z";
const LATER = "2026-12-22T21:00:00.000Z";
const added = (byName: string | null): Entry => ({
  fromStatus: null,
  toStatus: "accepted",
  byName,
  at: AT,
});
const accepted: Entry = { fromStatus: "new", toStatus: "accepted", byName: "Mike", at: LATER };

describe("addedByTech", () => {
  it("Given a timeline that starts accepted, then it answers that person's name and the time", () => {
    expect(addedByTech([added("Dani Reyes"), accepted])).toEqual({ name: "Dani Reyes", at: AT });
    expect(addedByTech([added(null)])).toEqual({ name: null, at: AT });
  });

  it("Given a job the office made, also one accepted later, then it answers null", () => {
    const made: Entry = { fromStatus: null, toStatus: "new", byName: "Avi Cohen", at: AT };

    expect(addedByTech([made])).toBeNull();
    expect(addedByTech([made, accepted])).toBeNull();
  });

  it("Given an empty timeline, then it answers null", () => {
    expect(addedByTech([])).toBeNull();
  });
});
