// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), shape.md "Shared rules": what
// both apps decide the same way, with no words in it.
import { describe, expect, it } from "vitest";
import {
  addressBody,
  isBusinessName,
  isBusinessPhone,
  missingAddressFields,
  PLACE_SEARCH_MIN_LENGTH,
  PLACE_SEARCH_WAIT_MS,
  placeCards,
  placeSearchText,
  SHARE_STEP,
  shareFacts,
  shareOf,
  US_ZONES,
  zoneOptions,
} from "./business-settings-rules";
import type { TeamMember } from "./contract/identity";

const form = {
  street: " 12 Oak St ",
  unit: " ",
  city: "Austin",
  region: "TX",
  postalCode: "78701",
};
const place = (placeId: string) => ({ placeId, name: placeId, address: null });
const member = (name: string, parts: Partial<TeamMember> = {}) =>
  ({
    name,
    manages: false,
    takesJobs: true,
    active: true,
    techPercent: null,
    ...parts,
  }) as TeamMember;
const owner = (parts: Partial<TeamMember> = {}) => member("Marcus", { manages: true, ...parts });

describe("name and address", () => {
  it("accepts a name that is not blank and a phone that is blank or real", () => {
    const names = ["Key Pro", "  "].map(isBusinessName);
    const phones = ["", "(512) 555-0142", "12"].map(isBusinessPhone);

    expect(names).toEqual([true, false]);
    expect(phones).toEqual([true, true, false]);
  });

  it("names every blank part of an address but the unit", () => {
    const blank = { street: " ", unit: "", city: "", region: "", postalCode: "" };

    expect(missingAddressFields(blank)).toEqual(["street", "city", "region", "postalCode"]);
    expect(missingAddressFields(form)).toEqual([]);
  });

  it("sends the whole address, trimmed, with the saved country, else US", () => {
    const first = addressBody(form, null);
    const kept = addressBody(form, { ...form, unit: null, country: "CA" });

    expect(first).toEqual({
      street: "12 Oak St",
      unit: null,
      city: "Austin",
      region: "TX",
      postalCode: "78701",
      country: "US",
    });
    expect(kept.country).toBe("CA");
  });
});

describe("place search", () => {
  it("searches from 3 characters, 300 ms after the last key, and keeps the picked place first", () => {
    const texts = [" Br ", " Bri "].map(placeSearchText);

    expect([PLACE_SEARCH_MIN_LENGTH, PLACE_SEARCH_WAIT_MS]).toEqual([3, 300]);
    expect(texts).toEqual([undefined, "Bri"]);
    expect(placeCards(place("a"), [place("b")])).toEqual([place("a"), place("b")]);
    expect(placeCards(place("b"), [place("b")])).toEqual([place("b")]);
    expect(placeCards(null, [place("b")])).toEqual([place("b")]);
  });
});

describe("time zones", () => {
  it("lists the seven US zones by key, and the saved one when it is another", () => {
    const zones = Object.keys(US_ZONES);

    expect(Object.values(US_ZONES)).toEqual([
      "eastern",
      "central",
      "mountain",
      "arizona",
      "pacific",
      "alaska",
      "hawaii",
    ]);
    expect(zoneOptions("America/Chicago")).toEqual(zones);
    expect(zoneOptions("Europe/London")).toEqual([...zones, "Europe/London"]);
  });
});

describe("tech share", () => {
  it("reads only a whole percent from 0 to 100, and moves by 5", () => {
    const read = ["45", " 0 ", "100", "", "37.5", "-1", "101"].map(shareOf);

    expect(read).toEqual([45, 0, 100, null, null, null, null]);
    expect(SHARE_STEP).toBe(5);
  });

  it("says who has a set share, whether every tech has one, and whether the owner follows the default", () => {
    const carlos = member("Carlos", { techPercent: 40 });

    const some = shareFacts([
      owner({ techPercent: 50 }),
      carlos,
      member("Dani"),
      member("Old Tom", { active: false, techPercent: 20 }),
    ]);
    const all = shareFacts([owner(), carlos]);

    expect(some).toEqual({ setShares: [carlos], everyTechSet: false, ownerFollows: false });
    expect(all).toEqual({ setShares: [carlos], everyTechSet: true, ownerFollows: true });
    expect(shareFacts([owner({ takesJobs: false })])).toEqual({
      setShares: [],
      everyTechSet: false,
      ownerFollows: false,
    });
  });
});
