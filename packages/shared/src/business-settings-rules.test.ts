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
import { type TeamMember, updateBusinessDetails } from "./contract/identity";
import type { JobPercentPreview } from "./contract/jobs";
import * as shared from "./index";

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
    const phones = ["", "512-555-0142", "12"].map(isBusinessPhone);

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

  it("says who has a set share, and whether every tech has one; an owner is no part of it (B710)", () => {
    const carlos = member("Carlos", { techPercent: 40 });

    const some = shareFacts([
      owner({ techPercent: 50 }),
      carlos,
      member("Dani"),
      member("Old Tom", { active: false, techPercent: 20 }),
    ]);
    const all = shareFacts([owner(), carlos]);

    expect(some).toEqual({ setShares: [carlos], everyTechSet: false });
    expect(all).toEqual({ setShares: [carlos], everyTechSet: true });
    expect(shareFacts([owner()])).toEqual({ setShares: [], everyTechSet: false });
  });
});

// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B710): one rule for both apps, through the door.
describe("a job an owner has", () => {
  const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a9";
  const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
  const preview = (percent: number): JobPercentPreview => ({
    jobId: "0193b6a0-7c00-7000-8000-0000000000c1",
    jobPercent: null,
    followPercent: 35,
    techName: null,
    percent,
    quotedPriceCents: null,
    partsCents: 0,
    split: null,
  });

  it("may be an owner's only when the preview says 0% and someone has the job", () => {
    const read = [
      shared.mayBeOwners(preview(0), OLIVE),
      shared.mayBeOwners(preview(35), OLIVE),
      shared.mayBeOwners(preview(0), null),
      shared.mayBeOwners(undefined, OLIVE),
    ];

    expect(read).toEqual([true, false, false, false]);
  });

  it("is an owner's when the team says that person's role is owner, not just that they manage", () => {
    const team = [
      owner({ userId: OLIVE, roleKey: "owner" }),
      member("Dani", { userId: DANI, roleKey: "technician", manages: true }),
    ];

    const read = [OLIVE, DANI, null].map((techId) => shared.isOwners(team, techId));

    expect(read).toEqual([true, false, false]);
    expect(shared.isOwners([], OLIVE)).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595), "What the apps send".
describe("odd characters the apps would send (B595)", () => {
  it("Given an address with an odd character in each part, when its body is built, then every part is one clean line the contract accepts; a unit with nothing left is null", () => {
    const dirty = {
      street: "12\tOak St \ud83d",
      unit: "\u0007\udc00",
      city: "Aus\u0000tin",
      region: "T\r\nX",
      postalCode: "78\u007f701",
    };

    const body = addressBody(dirty, null);

    expect(body).toEqual({
      street: "12 Oak St",
      unit: null,
      city: "Aus tin",
      region: "T X",
      postalCode: "78 701",
      country: "US",
    });
    expect(updateBusinessDetails.body.safeParse({ address: body }).success).toBe(true);
  });

  it("Given a needed address part of odd characters only, when the form is checked, then it says the part is missing", () => {
    const odd = "\u0007\ud83d";
    const dirty = { street: odd, unit: odd, city: odd, region: odd, postalCode: odd };

    const missing = missingAddressFields(dirty);

    expect(missing).toEqual(["street", "city", "region", "postalCode"]);
  });

  it("Given a business or address search with an odd character, when it is asked, then the text sent is clean; under 3 characters once clean, an emoji counting as one, nothing is asked", () => {
    const typed = ["Br\u0000ight \ud83d", "ab\u0007", "\u0007\u0001\u0002", "a😀", "ab😀"];

    const sent = typed.map(placeSearchText);

    expect(sent).toEqual(["Br ight", undefined, undefined, undefined, "ab😀"]);
  });

  it("Given a saved or found Google place with an odd character, when its card is picked, then the place sent is clean", () => {
    const saved = { placeId: "saved", name: "Key\tPro \ud83d", address: "1 Main\u0007St" };
    const found = { placeId: "found", name: "Lock\nShop", address: "\udc00" };

    const cards = placeCards(saved, [found]);

    expect(cards).toEqual([
      { placeId: "saved", name: "Key Pro", address: "1 Main St" },
      { placeId: "found", name: "Lock Shop", address: null },
    ]);
    const accepted = cards.map(
      (googlePlace) => updateBusinessDetails.body.safeParse({ googlePlace }).success,
    );
    expect(accepted).toEqual([true, true]);
  });
});
