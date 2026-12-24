// Spec: agent-os/specs/2026-12-24-1015-web-settings-rules (B583), Red: the business name has one
// rule, the API's. The name is cleaned first, then 1 to 80 characters, an emoji is one.
import { describe, expect, it } from "vitest";
import { isBusinessName, oneLine, updateBusinessDetails } from "./index";

const KEY = "\u{1F511}";
const HALF = "\uD83D";

describe("the business name", () => {
  it("Given a name of control characters only, then `isBusinessName` is false", () => {
    const answers = ["\u0007\u0001", " \u0000 ", "\u009F"].map(isBusinessName);

    expect(answers).toEqual([false, false, false]);
  });

  it.each([
    ["41 emoji", KEY.repeat(41), true],
    ["80 emoji", KEY.repeat(80), true],
    ["80 letters and half an emoji", `${"a".repeat(80)}${HALF}`, true],
    ["81 letters", "a".repeat(81), false],
    ["81 emoji", KEY.repeat(81), false],
  ])("Given a name of %s, then `isBusinessName` is as the API counts", (_what, name, isRight) => {
    const answer = isBusinessName(name);

    expect(answer).toBe(isRight);
  });

  it("Given each of these names, then `isBusinessName` answers what the contract of `updateBusinessDetails` answers for the name once `oneLine` cleaned it", () => {
    const names = {
      plain: "Key Pro",
      blank: "  ",
      "a tab inside": "Key\tPro",
      "control characters only": "\u0007\u0001",
      "half an emoji only": HALF,
      "80 letters": "a".repeat(80),
      "80 letters and spaces": `  ${"a".repeat(80)}  `,
      "80 letters and half an emoji": `${"a".repeat(80)}${HALF}`,
      "81 letters": "a".repeat(81),
      "40 emoji": KEY.repeat(40),
      "41 emoji": KEY.repeat(41),
      "80 emoji": KEY.repeat(80),
      "81 emoji": KEY.repeat(81),
    };
    const answersOf = (isRight: (name: string) => boolean | undefined) =>
      Object.fromEntries(Object.entries(names).map(([what, name]) => [what, isRight(name)]));

    const shared = answersOf(isBusinessName);
    const contract = answersOf(
      (name) => updateBusinessDetails.body?.safeParse({ name: oneLine(name) }).success,
    );

    expect(shared).toEqual(contract);
  });
});
