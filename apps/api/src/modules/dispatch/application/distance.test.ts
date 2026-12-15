// Spec: agent-os/specs/2026-12-15-1140-offer-area (Offer distance)
import { describe, expect, it } from "vitest";
import { milesBetween } from "./distance";

describe("milesBetween", () => {
  it("Given two points 1 degree of latitude apart, when the distance is worked out, then it is 69.1 mi", () => {
    const from = { lat: 40, lng: -74 };
    const to = { lat: 41, lng: -74 };

    const miles = milesBetween(from, to);

    expect(miles).toBe(69.1);
  });

  it("Given the same point twice, when the distance is worked out, then it is 0", () => {
    const point = { lat: 40.6635, lng: -73.9826 };

    const miles = milesBetween(point, point);

    expect(miles).toBe(0);
  });

  it("Given points across the date line, when the distance is worked out, then it is the short way round, rounded to 0.1", () => {
    // 1 degree of longitude on the equator is 69.1 mi, whichever side of 180 they are.
    const from = { lat: 0, lng: 179.5 };
    const to = { lat: 0, lng: -179.5 };

    const miles = milesBetween(from, to);

    expect(miles).toBe(69.1);
  });
});
