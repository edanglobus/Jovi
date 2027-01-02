// Spec: agent-os/specs/2026-12-22-1300-web-new-job-fields (B366): one joining rule for both apps.
import { describe, expect, it } from "vitest";
import {
  addressAskWait,
  addressLanguage,
  addressWithNote,
  keepsPick,
  lacksStreetNumber,
  pickedAddress,
  withoutUnit,
} from "./index";

describe("addressWithNote", () => {
  it('Given a street and an apt note, when `addressWithNote` joins them, then it gives "<street>, <note>", both trimmed; a blank note gives the street alone', () => {
    const joined = addressWithNote("  412 7th Ave ", " Apt 4B  ");
    const empty = addressWithNote(" 412 7th Ave ", "");
    const spaces = addressWithNote("412 7th Ave", "   ");

    expect(joined).toBe("412 7th Ave, Apt 4B");
    expect(empty).toBe("412 7th Ave");
    expect(spaces).toBe("412 7th Ave");
  });
});

// Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640)
describe("lacksStreetNumber", () => {
  it("Given a town alone, then it lacks one, whatever its zip code says", () => {
    const towns = ["Holly Hill, SC 29059, USA", "long beach", " Main St, Brooklyn, NY 11201"];

    expect(towns.map(lacksStreetNumber)).toEqual([true, true, true]);
  });

  it("Given a street with a number, or nothing typed, then it does not", () => {
    const fine = [
      "",
      "  ",
      "412 7th Ave, Brooklyn",
      "Pier 39, San Francisco",
      "רחוב הרצל 12, חיפה",
    ];

    expect(fine.filter(lacksStreetNumber)).toEqual([]);
  });
});

// Spec: agent-os/specs/2027-01-01-2000-better-address-suggestions (B991)
describe("withoutUnit", () => {
  it.each([
    ["412 7th Ave Apt 4B", "412 7th Ave", "Apt 4B"],
    ["412 7th Ave, apt. 4, Brooklyn", "412 7th Ave, Brooklyn", "apt. 4"],
    ["412 7th Ave #12 Brooklyn", "412 7th Ave Brooklyn", "#12"],
    ["9 Oak Ave suite B", "9 Oak Ave", "suite B"],
    ["9 Oak Ave Apt PH1", "9 Oak Ave", "Apt PH1"],
    ["9 Oak Ave, Floor 3, Apt 12", "9 Oak Ave", "Floor 3, Apt 12"],
    ["9 Oak Ave Fl 3", "9 Oak Ave", "Fl 3"],
    ["הרצל 12 דירה ב", "הרצל 12", "דירה ב"],
    ["הרצל 12 דירה 4, חיפה", "הרצל 12, חיפה", "דירה 4"],
  ])("Given %s, then the unit is left out of the search", (typed, address, unit) => {
    expect(withoutUnit(typed)).toEqual({ address, unit });
  });

  it.each([
    "1 Main St, Miami, FL 33101",
    "12 Unity St",
    "unit 4",
    "412 7th Ave Apt",
    "5 Steele St",
    "200 Route #9 Lodi",
    "3 Suite S Main",
  ])("Given %s, then nothing is left out", (typed) => {
    expect(withoutUnit(typed)).toEqual({ address: typed, unit: "" });
  });
});

describe("pickedAddress", () => {
  const place = (mainText: string, secondaryText: string | null = "Brooklyn, NY") => ({
    mainText,
    secondaryText,
  });
  const street = (mainText: string) => ({ ...place(mainText), isStreet: true });

  it("Given a typed unit, then it comes back after the picked address", () => {
    expect(pickedAddress("412 7th ave apt 4b", place("412 7th Ave"))).toEqual({
      text: "412 7th Ave, Brooklyn, NY, apt 4b",
      unit: "apt 4b",
      isWhole: true,
    });
  });

  it.each([
    ["412 7th", "7th Ave", "412 7th Ave, Brooklyn, NY"],
    ["12 main", "Main St", "12 Main St, Brooklyn, NY"],
    ["412 East 7th St", "E 7th St", "412 E 7th St, Brooklyn, NY"],
    ["412 Saint Marks", "St Marks Pl", "412 St Marks Pl, Brooklyn, NY"],
    ["412-B Main St", "Main St", "412-B Main St, Brooklyn, NY"],
    ["Herzl 12", "Herzl St", "Herzl St 12, Brooklyn, NY"],
    ["הרצל 12", "הרצל", "הרצל 12, Brooklyn, NY"],
    ["רחוב הרצל 12 חיפה", "הרצל", "הרצל 12, Brooklyn, NY"],
    ["הרצל 12/4", "הרצל", "הרצל 12/4, Brooklyn, NY"],
  ])(
    "Given %s and the street %s alone, then the number stays and the place is not whole",
    (typed, main, text) => {
      expect(pickedAddress(typed, street(main))).toMatchObject({ text, isWhole: false });
    },
  );

  it.each([
    ["7 ave", "7th Ave"],
    ["main st", "Main St"],
    ["route 12", "Route 12"],
  ])("Given %s and the street %s, then no house number was typed", (typed, main) => {
    expect(pickedAddress(typed, street(main)).isWhole).toBe(true);
  });

  it("Given Google's row has the unit already, then it is not added twice", () => {
    expect(pickedAddress("412 7th Ave Apt 4B", place("412 7th Ave #4B")).text).toBe(
      "412 7th Ave #4B, Brooklyn, NY",
    );
  });

  it.each([
    ["7 eleven", "7-Eleven"],
    ["הרצל 12", "הרצליה"],
    ["12 main", "120 Main St"],
    ["412 7th", "Starbucks"],
    ["main", "Main St"],
    ["kefar tavor", "Kfar Tavor"],
  ])("Given %s and %s, then the pick is as Google has it", (typed, main) => {
    expect(pickedAddress(typed, place(main, null))).toEqual({
      text: main,
      unit: "",
      isWhole: true,
    });
  });
});

describe("keepsPick", () => {
  it("Given text added after the pick, then it is kept; given another address, then it is not", () => {
    const picked = "412 7th Ave, Brooklyn, NY";
    const kept = [picked, `${picked},`, `${picked} Apt 4`, `${picked} · Gate 2`];
    const lost = ["412 7th Ave, Brooklyn", `${picked}C`, "9 Oak Ave", ""];

    expect(kept.map((typed) => keepsPick(picked, typed))).toEqual(kept.map(() => true));
    expect(lost.map((typed) => keepsPick(picked, typed))).toEqual(lost.map(() => false));
  });
});

describe("addressLanguage", () => {
  it("Given Hebrew letters, then Hebrew; else English", () => {
    expect([addressLanguage("הרצל 12"), addressLanguage("Herzl 12")]).toEqual(["he", "en"]);
  });
});

// Spec: agent-os/specs/2027-01-02-0800-addresses-while-typing (B1023)
describe("addressAskWait", () => {
  it.each([
    ["no ask yet", null, 0],
    ["the first, 100 ms ago", { at: 1000, asks: 1 }, 150],
    ["the first, 300 ms ago", { at: 800, asks: 1 }, 0],
    ["the fifth, 300 ms ago", { at: 800, asks: 5 }, 200],
    ["the fifth just now: a pause is answered after 300 ms", { at: 1100, asks: 5 }, 300],
    ["the ninth, 900 ms ago", { at: 200, asks: 9 }, 100],
  ])("Given %s, then the next one waits", (_what, last, wait) => {
    expect(addressAskWait(last, 1100)).toBe(wait);
  });
});
