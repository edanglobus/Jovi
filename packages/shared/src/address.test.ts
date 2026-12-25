// Spec: agent-os/specs/2026-12-22-1300-web-new-job-fields (B366): one joining rule for both apps.
import { describe, expect, it } from "vitest";
import { addressWithNote, lacksStreetNumber } from "./index";

describe("addressWithNote", () => {
  it('Given a street and an apt note, when `addressWithNote` joins them, then it gives "<street> · <note>", both trimmed; a blank note gives the street alone', () => {
    const joined = addressWithNote("  412 7th Ave ", " Apt 4B  ");
    const empty = addressWithNote(" 412 7th Ave ", "");
    const spaces = addressWithNote("412 7th Ave", "   ");

    expect(joined).toBe("412 7th Ave · Apt 4B");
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
