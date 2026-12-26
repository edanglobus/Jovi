// Spec: agent-os/specs/2026-12-26-1615-phone-any-country
import { describe, expect, it } from "vitest";
import {
  findPhoneCountries,
  joinPhone,
  PHONE_COUNTRIES,
  phoneCountryOf,
  splitPhone,
  toE164,
} from "./index";

const saved = (code: string, typed: string) => {
  const result = toE164(joinPhone(code, typed));
  return result.ok ? result.value : result.error;
};
const found = (typed: string) => findPhoneCountries(typed).map(({ name }) => name);

describe("a number as written at home, with its country", () => {
  it.each([
    ["972", "050-123-4567", "+972501234567"],
    ["972", "50 123 4567", "+972501234567"],
    ["972", "(050) 1234567", "+972501234567"],
    ["44", "07911 123456", "+447911123456"],
    ["7", "8 (912) 345-67-89", "+79123456789"],
    ["36", "06 20 123 4567", "+36201234567"],
    ["39", "06 6982 1234", "+390669821234"],
    ["225", "07 12 34 56 78", "+2250712345678"],
    ["1", "718-555-0142", "+17185550142"],
    ["52", "55 1234 5678", "+525512345678"],
  ])("Given +%s and %s, then it is saved as %s", (code, typed, phone) => {
    expect(saved(code, typed)).toBe(phone);
  });

  it("Given a number written with its country and the 0 of home, then the 0 goes", () => {
    expect(toE164("+972 (0)50-123-4567")).toEqual({ ok: true, value: "+972501234567" });
  });

  it("Given a country and no number, then the phone is missing; a short one is not valid", () => {
    expect(saved("972", "")).toBe("phone_missing");
    expect(saved("972", "050")).toBe("phone_invalid");
  });

  it("Given a US code and a number from abroad, then it is not valid", () => {
    expect(saved("1", "050-123-4567")).toBe("phone_invalid");
  });
});

describe("the two parts of a phone field", () => {
  it.each([
    ["", { code: "1", number: "" }],
    ["718-555-0142", { code: "1", number: "718-555-0142" }],
    ["+17185550142", { code: "1", number: "718-555-0142" }],
    ["+972501234567", { code: "972", number: "501234567" }],
    ["+972 050-123-4567", { code: "972", number: "050-123-4567" }],
    ["00972501234567", { code: "972", number: "501234567" }],
    ["+972 ", { code: "972", number: "" }],
    ["+97", { code: "1", number: "+97" }],
    ["+44 (0)7911 123456", { code: "44", number: "(0)7911 123456" }],
  ])("Given %j, then the field shows %j", (text, parts) => {
    expect(splitPhone(text)).toEqual(parts);
  });

  it("Given a number typed one key at a time, then both parts stay as typed", () => {
    let text = joinPhone("972", "");
    for (const key of "050-1234567") {
      const { code, number } = splitPhone(text);
      text = joinPhone(code, number + key);
    }
    expect(splitPhone(text)).toEqual({ code: "972", number: "050-1234567" });
  });

  it("Given a whole number pasted under another country, then its own country wins", () => {
    expect(joinPhone("972", "+44 7911 123456")).toBe("+44 7911 123456");
    expect(joinPhone("972", "+1 (718) 555-0142")).toBe("718-555-0142");
    expect(splitPhone(joinPhone("1", "00972501234567")).code).toBe("972");
  });
});

describe("the list of countries", () => {
  it("Given a name, a part of it, no accents or a code, then the country is found", () => {
    expect(found("isr")).toEqual(["Israel"]);
    expect(found("+972")).toEqual(["Israel"]);
    expect(found("curacao")).toEqual(["Curaçao"]);
    expect(found("")).toHaveLength(PHONE_COUNTRIES.length);
    expect(found("xyz")).toEqual([]);
  });

  it("Given a code countries share, then the largest one shows for it", () => {
    const names = ["1", "7", "39", "44", "972"].map((code) => phoneCountryOf(code)?.name);
    expect(names).toEqual(["United States", "Russia", "Italy", "United Kingdom", "Israel"]);
  });

  it("Given every code, then none is the start of another, so a whole number has one country", () => {
    const codes = [...new Set(PHONE_COUNTRIES.map(({ code }) => code))];
    const clashes = codes.filter((a) => codes.some((b) => a !== b && b.startsWith(a)));
    expect(clashes).toEqual([]);
    expect(new Set(PHONE_COUNTRIES.map(({ name }) => name)).size).toBe(PHONE_COUNTRIES.length);
  });
});
