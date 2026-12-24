// Spec: agent-os/specs/2026-12-24-1015-web-settings-rules (B583), Pins: the words of Settings stay the
// same when its rules come from `@jovi/shared`.
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { checkPhone, zoneText } from "./business-details";

describe("the words of Settings, Business", () => {
  it('Given a blank, a US or an international phone, then `checkPhone` has no line; given "12", then "Enter a valid phone number."', () => {
    const right = ["", "  ", "(214) 555-0142", "+44 20 7946 0958"].map(checkPhone);
    const wrong = checkPhone("12").phone;

    expect(right).toEqual([{}, {}, {}, {}]);
    expect(wrong && t(wrong)).toBe("Enter a valid phone number.");
  });

  it.each([
    ["America/New_York", "Eastern Time, New York"],
    ["America/Chicago", "Central Time, Chicago"],
    ["America/Denver", "Mountain Time, Denver"],
    ["America/Phoenix", "Arizona Time, Phoenix"],
    ["America/Los_Angeles", "Pacific Time, Los Angeles"],
    ["America/Anchorage", "Alaska Time, Anchorage"],
    ["Pacific/Honolulu", "Hawaii Time, Honolulu"],
    ["America/Halifax", "Atlantic Time, Halifax"],
  ])("Given the zone %s, then `zoneText` says its name and city, %s", (zone, text) => {
    const said = zoneText(zone);

    expect(said).toBe(text);
  });
});
