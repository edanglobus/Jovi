// Spec: agent-os/specs/2026-12-15-2015-time-zone-refresh (B222)
import { getBusinessTimeZone } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { businessTimeZoneOptions, rereadOnFront, ZONE_ROUTE, zoneToShow } from "./time-zone";

describe("business time zone refresh", () => {
  it("Given the zone was read before, when a screen that shows dates opens again, then the phone asks the route again (the zone is never held as fresh)", () => {
    const options = businessTimeZoneOptions("biz-a");

    expect(options.staleTime).toBe(0);
  });

  it("Given the app was in the back, when it comes to the front on a screen that shows dates, then the phone asks for the zone again, with no restart and no new sign in", () => {
    const again = rereadOnFront({ wasActive: false, active: true });

    expect(again).toBe(true);
  });

  it("does not reread while the app stays in front or goes to the back", () => {
    expect(rereadOnFront({ wasActive: true, active: true })).toBe(false);
    expect(rereadOnFront({ wasActive: true, active: false })).toBe(false);
    expect(rereadOnFront({ wasActive: false, active: false })).toBe(false);
  });

  it("Given the reread answers a new zone, when job dates show, then they use the new zone without leaving the screen", () => {
    const zone = zoneToShow({ data: "America/Denver", errorCode: null });

    expect(zone).toBe("America/Denver");
  });

  it("Given the reread fails or the phone is offline, when job dates show, then they keep the last business zone read, not the phone's", () => {
    const failed = zoneToShow({ data: "America/Denver", errorCode: "server_error" });
    const offline = zoneToShow({ data: "America/Denver", errorCode: "network" });

    expect(failed).toBe("America/Denver");
    expect(offline).toBe("America/Denver");
  });

  it("Given a tech, when the phone rereads the zone, then it uses the member route getBusinessTimeZone, never an owner-only route", () => {
    expect(ZONE_ROUTE).toBe(getBusinessTimeZone);
  });

  it("Given a member of businesses A and B, when the phone shows A, then dates use A's zone, never B's (one zone per business id)", () => {
    const a = businessTimeZoneOptions("biz-a").queryKey;
    const b = businessTimeZoneOptions("biz-b").queryKey;

    expect(a).toEqual(["businessTimeZone", "biz-a"]);
    expect(a).not.toEqual(b);
  });

  it("Given the reread answers 404 not_found (member disabled or business removed), when dates show, then the old business zone is dropped and dates use the phone's zone, else UTC", () => {
    const zone = zoneToShow({ data: "America/Denver", errorCode: "not_found" });

    expect(zone).toBeUndefined();
  });
});
