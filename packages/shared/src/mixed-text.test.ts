// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (Addresses in two languages)
import { describe, expect, it } from "vitest";
import { directionMark } from "./mixed-text";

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
