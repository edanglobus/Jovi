// Spec: agent-os/specs/2026-12-15-2015-time-zone-refresh (B222, New job)
import { describe, expect, it } from "vitest";
import { newJobZoneOptions, newJobZoneRereads, zoneAndTechs } from "./zone-read";

describe("New job time zone read", () => {
  it("Given the owner opens New job, when the zone was read before, then the When picker asks for it again (not after an hour)", () => {
    const options = newJobZoneOptions("biz-a");

    expect(options.staleTime).toBe(0);
    expect(options.queryKey).toEqual(["newJob", "timeZone", "biz-a"]);
    // B379: one board read gives the zone and the techs, every 60 s while New job is open.
    expect(zoneAndTechs({ timeZone: "America/Chicago", techs: [], day: "2026-12-15" })).toEqual({
      timeZone: "America/Chicago",
      techs: [],
    });
    expect(options).toMatchObject({ refetchInterval: 60_000 });
  });

  it("Given the app comes back to the front on New job, then the When picker asks for the zone again", () => {
    const again = newJobZoneRereads({ wasActive: false, active: true });

    expect(again).toBe(true);
  });
});
