// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (Addresses in two languages)
import { describe, expect, it } from "vitest";
import { directionMark, lineMark } from "./mixed-text";

describe("directionMark", () => {
  it.each([
    ["דיסייף - Dsafe, Nakhal Poleg Street, Tzur Yitzhak, Israel", "\u200e"],
    ["44 דיסייף, Nakhal Poleg Street, Israel", "\u200e"],
    ["Shenkin Street 44, Tel Aviv, Israel", ""],
    ["Dsafe דיסייף, Israel", ""],
    ["שנקין 44, תל אביב", ""],
    ["שנקין 44, תל אביב, IL", ""],
    ["12", ""],
    ["", ""],
  ])("Given %j, then it starts from the left only when it is mostly Latin", (text, mark) => {
    expect(directionMark(text)).toBe(mark);
  });
});

// Spec: agent-os/specs/2027-01-02-0330-qa-second-round
describe("lineMark", () => {
  it.each([
    ["שרה", "\u200e"],
    ["רחוב הרצל 12, כפר תבור", "\u200e"],
    ["12 רחוב הרצל", "\u200e"],
    ["Yael בר-און", ""],
    ["Lucy Hale", ""],
    ["", ""],
  ])("Given the name or address %j, then it starts on the left", (text, mark) => {
    expect(lineMark(text)).toBe(mark);
  });
});
